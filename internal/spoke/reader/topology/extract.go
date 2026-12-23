package topology

import (
	"fmt"
	"slices"
	"sort"
	"strings"

	autoscalingv2 "k8s.io/api/autoscaling/v2"
	corev1 "k8s.io/api/core/v1"
	discoveryv1 "k8s.io/api/discovery/v1"
	networkingv1 "k8s.io/api/networking/v1"
	policyv1 "k8s.io/api/policy/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/labels"
	"k8s.io/apimachinery/pkg/runtime/schema"
)

const (
	RelOwnedBy         = "owned_by"
	RelRunsOn          = "runs_on"
	RelMounts          = "mounts"
	RelBoundTo         = "bound_to"
	RelProvisionedBy   = "provisioned_by"
	RelCSINodePlugin   = "csi_node_plugin"
	RelSelects         = "selects"
	RelRoutesTo        = "routes_to"
	RelAttachedTo      = "attached_to"
	RelManagedBy       = "managed_by"
	RelReferences      = "references"
	RelEgressTo        = "egress_to"
	RelOperatorConv    = "operator_convention"
	RelPrimary         = "primary"
	RelReplica         = "replica"
	RelScales          = "scales"
	RelProtects        = "protects"
	KindCSIDriver      = "CSIDriver"
	registrarContainer = "csi-node-driver-registrar"
)

// hubWorkloads 是集群枢纽（DESIGN §4.3）：CoreDNS、CNI、kube-proxy。按 kube-system 中的 k8s-app 标签识别。
var hubWorkloads = map[string]bool{
	"kube-dns": true, "coredns": true, "cilium": true, "calico-node": true, "flannel": true,
	"canal": true, "kube-router": true, "kube-proxy": true, "antrea-agent": true, "weave-net": true,
}

func isHub(namespace string, lbl map[string]string) bool {
	if namespace != "kube-system" && namespace != "calico-system" {
		return false
	}
	return hubWorkloads[lbl["k8s-app"]] || hubWorkloads[lbl["app.kubernetes.io/name"]]
}

// ObjectNode 构造对象自己的节点。对象无法生成合法的键时返回 *KeyError。
func ObjectNode(kind string, obj metav1.Object) (Node, error) {
	n, err := NewNode(kind, obj.GetNamespace(), obj.GetName(), string(obj.GetUID()), obj.GetLabels())
	if err != nil {
		return Node{}, err
	}
	n.Hub = isHub(obj.GetNamespace(), obj.GetLabels())
	return n, nil
}

// generic 贡献对象自己的节点与 ownerReferences 产生的占位节点和 owned_by 边，并返回对象自己的键。
// 对象自己无法生成合法的键时只返回问题，键为空串。
func generic(kind string, obj metav1.Object) (Contribution, string) {
	var c Contribution
	self, err := ObjectNode(kind, obj)
	if err != nil {
		c.Problems = append(c.Problems, KeyProblem(err))
		return c, ""
	}
	c.Nodes = append(c.Nodes, NodeContribution{Node: self, Own: true})
	for _, ref := range obj.GetOwnerReferences() {
		gv, err := schema.ParseGroupVersion(ref.APIVersion)
		if err != nil {
			c.fail(kind, obj.GetNamespace(), obj.GetName(), fmt.Sprintf("ownerReference %q has invalid apiVersion %q", ref.Name, ref.APIVersion))
			continue
		}
		ok := KindName(gv.Group, ref.Kind)
		// 集群级 owner（例如静态 Pod 的 Node）没有命名空间
		owner := c.ref(ok, OwnerNamespace(ok, obj.GetNamespace()), ref.Name, string(ref.UID), false)
		ev := "ownerReference"
		if ref.Controller != nil && *ref.Controller {
			ev = "ownerReference (controller)"
		}
		c.edge(Structural(self.Key, owner, RelOwnedBy, ScopeService, ev))
	}
	return c, self.Key
}

// Generic 是只贡献自身节点和 owner 边的对象（Node、ReplicaSet、Deployment、StatefulSet、DaemonSet、Job、CronJob、Service 等）。
func Generic(kind string, obj metav1.Object) Contribution {
	c, _ := generic(kind, obj)
	return c
}

// Pod 贡献 Pod 节点、owner 边、Pod→Node、Pod→PVC、PV→CSI node plugin，以及配置引用边。
func Pod(lk Lookup, pod *corev1.Pod) Contribution {
	c, self := generic("Pod", pod)
	if self == "" {
		return c
	}
	// 自己的节点在第一位（generic 先加入它）
	c.Nodes[0].Node.Images = PodImages(pod)
	if pod.Spec.NodeName != "" {
		node := c.ref("Node", "", pod.Spec.NodeName, "", false)
		c.edge(Structural(self, node, RelRunsOn, ScopeInstance, "spec.nodeName"))
	}
	for _, v := range pod.Spec.Volumes {
		var claim string
		switch {
		case v.PersistentVolumeClaim != nil:
			claim = v.PersistentVolumeClaim.ClaimName
		case v.Ephemeral != nil:
			claim = pod.Name + "-" + v.Name
		default:
			continue
		}
		pvc := c.ref("PersistentVolumeClaim", pod.Namespace, claim, "", false)
		c.edge(Structural(self, pvc, RelMounts, ScopeInstance, "volume "+v.Name))
		csiPluginEdge(lk, pod, claim, &c)
	}
	configRefs(lk, pod, &c)
	return c
}

// csiPluginEdge 贡献 PV → 本节点 CSI node plugin Pod 的边：PV 在哪个节点上被使用，就依赖那个节点上的 node plugin。
func csiPluginEdge(lk Lookup, pod *corev1.Pod, claim string, c *Contribution) {
	if pod.Spec.NodeName == "" {
		return
	}
	pvc, ok := lk.PVC(pod.Namespace, claim)
	if !ok || pvc.Spec.VolumeName == "" {
		return
	}
	pv, ok := lk.PV(pvc.Spec.VolumeName)
	if !ok || pv.Spec.CSI == nil {
		return
	}
	plugin, ok := lk.CSINodePlugin(pv.Spec.CSI.Driver, pod.Spec.NodeName)
	if !ok {
		return
	}
	pn := c.ref("Pod", plugin.Namespace, plugin.Name, string(plugin.UID), false)
	c.edge(Structural(c.key("PersistentVolume", "", pv.Name), pn, RelCSINodePlugin, ScopeInstance,
		"driver "+pv.Spec.CSI.Driver+" on node "+pod.Spec.NodeName))
}

// configRefs 贡献配置引用边（DESIGN §4.2，置信度 0.7），起点是 Pod 的顶层 owner（通常是 Deployment 或 StatefulSet）。
// 只输出名称：Service DNS 名、ConfigMap 名、Secret 名；环境变量和 ConfigMap 的取值不进入输出。Secret 从不读取。
func configRefs(lk Lookup, pod *corev1.Pod, c *Contribution) {
	from, err := RootOwner(lk, "Pod", pod.Namespace, pod.Name)
	if err != nil {
		c.Problems = append(c.Problems, KeyProblem(err))
		return
	}
	ns := pod.Namespace
	edges := map[string]Edge{}
	add := func(to, evidence string) {
		if to == "" {
			return
		}
		e := Edge{From: from, To: to, Relation: RelReferences, Provenance: ProvConfigRef, Confidence: ConfConfigRef, Scope: ScopeService, Evidence: clip(evidence)}
		if _, ok := edges[e.ID()]; !ok {
			edges[e.ID()] = e
		}
	}
	svc := func(value, evidence string) {
		for _, r := range FindServiceRefs(lk, ns, value) {
			add(c.key("Service", r.Namespace, r.Name), evidence)
		}
	}
	cmAll := func(name, evidence string) {
		add(c.key("ConfigMap", ns, name), evidence)
		cm, ok := lk.ConfigMap(ns, name)
		if !ok {
			return
		}
		keys := make([]string, 0, len(cm.Data))
		for k := range cm.Data {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			svc(cm.Data[k], "ConfigMap "+name+" key "+k)
		}
	}
	containers := append(append([]corev1.Container{}, pod.Spec.InitContainers...), pod.Spec.Containers...)
	for _, ct := range containers {
		for _, env := range ct.Env {
			switch {
			case env.ValueFrom == nil:
				svc(env.Value, "env "+env.Name)
			case env.ValueFrom.ConfigMapKeyRef != nil:
				ref := env.ValueFrom.ConfigMapKeyRef
				add(c.key("ConfigMap", ns, ref.Name), "env "+env.Name)
				if cm, ok := lk.ConfigMap(ns, ref.Name); ok {
					svc(cm.Data[ref.Key], "env "+env.Name+" from ConfigMap "+ref.Name+" key "+ref.Key)
				}
			case env.ValueFrom.SecretKeyRef != nil:
				add(c.key("Secret", ns, env.ValueFrom.SecretKeyRef.Name), "env "+env.Name+" secretKeyRef")
			}
		}
		for _, ef := range ct.EnvFrom {
			if ef.ConfigMapRef != nil {
				cmAll(ef.ConfigMapRef.Name, "envFrom ConfigMap "+ef.ConfigMapRef.Name)
			}
			if ef.SecretRef != nil {
				add(c.key("Secret", ns, ef.SecretRef.Name), "envFrom Secret")
			}
		}
	}
	for _, v := range pod.Spec.Volumes {
		switch {
		case v.ConfigMap != nil:
			cmAll(v.ConfigMap.Name, "volume "+v.Name)
		case v.Secret != nil:
			add(c.key("Secret", ns, v.Secret.SecretName), "volume "+v.Name)
		case v.Projected != nil:
			for _, src := range v.Projected.Sources {
				if src.ConfigMap != nil {
					cmAll(src.ConfigMap.Name, "projected volume "+v.Name)
				}
				if src.Secret != nil {
					add(c.key("Secret", ns, src.Secret.Name), "projected volume "+v.Name)
				}
			}
		}
	}
	ids := make([]string, 0, len(edges))
	for id := range edges {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	for _, id := range ids {
		c.Edges = append(c.Edges, edges[id])
	}
}

// ConfigRefsChanged 判断 ConfigMap 的取值变化是否影响 configRefs 的结果：它只使用每个键里引用的 Service。
// 台账、进度这类频繁改写但不引用 Service 的 ConfigMap 不需要重算 Pod。
func ConfigRefsChanged(lk Lookup, old, next *corev1.ConfigMap) bool {
	differs := func(a, b map[string]string) bool {
		for k, v := range a {
			if v != b[k] && !slices.Equal(FindServiceRefs(lk, next.Namespace, v), FindServiceRefs(lk, next.Namespace, b[k])) {
				return true
			}
		}
		return false
	}
	return differs(old.Data, next.Data) || differs(next.Data, old.Data)
}

// PVC 贡献 PVC → PV。
func PVC(pvc *corev1.PersistentVolumeClaim) Contribution {
	c, self := generic("PersistentVolumeClaim", pvc)
	if self != "" && pvc.Spec.VolumeName != "" {
		pv := c.ref("PersistentVolume", "", pvc.Spec.VolumeName, "", false)
		c.edge(Structural(self, pv, RelBoundTo, ScopeInstance, "spec.volumeName"))
	}
	return c
}

// PV 贡献 PV → CSIDriver。CSIDriver 是存储枢纽。
func PV(pv *corev1.PersistentVolume) Contribution {
	c, self := generic("PersistentVolume", pv)
	if self != "" && pv.Spec.CSI != nil {
		d := c.ref(KindCSIDriver, "", pv.Spec.CSI.Driver, "", true)
		c.edge(Structural(self, d, RelProvisionedBy, ScopeInstance, "spec.csi.driver"))
	}
	return c
}

// HPA 贡献 HorizontalPodAutoscaler 节点、owner 边，以及 HPA → spec.scaleTargetRef 指向的工作负载（scales，ADR 0184）。
// 伸缩对象的 kind 按 scaleTargetRef 的 apiVersion 写成 KindName 的形式，与 ownerReference 推出的键相同。
func HPA(h *autoscalingv2.HorizontalPodAutoscaler) Contribution {
	c, self := generic("HorizontalPodAutoscaler", h)
	ref := h.Spec.ScaleTargetRef
	if self == "" || ref.Kind == "" || ref.Name == "" {
		return c
	}
	gv, err := schema.ParseGroupVersion(ref.APIVersion)
	if err != nil {
		c.fail("HorizontalPodAutoscaler", h.Namespace, h.Name, fmt.Sprintf("spec.scaleTargetRef has invalid apiVersion %q", ref.APIVersion))
		return c
	}
	kind := KindName(gv.Group, ref.Kind)
	target := c.ref(kind, OwnerNamespace(kind, h.Namespace), ref.Name, "", false)
	c.edge(Structural(self, target, RelScales, ScopeService, "spec.scaleTargetRef "+ref.Kind+"/"+ref.Name))
	return c
}

// EndpointSlice 贡献 Service → Pod（selects）。EndpointSlice 自身不成为节点。
func EndpointSlice(es *discoveryv1.EndpointSlice) Contribution {
	var c Contribution
	svcName := es.Labels[discoveryv1.LabelServiceName]
	if svcName == "" {
		return c
	}
	svc := c.ref("Service", es.Namespace, svcName, "", false)
	if svc == "" {
		return c
	}
	for _, ep := range es.Endpoints {
		if ep.TargetRef == nil || ep.TargetRef.Kind != "Pod" {
			continue
		}
		ns := ep.TargetRef.Namespace
		if ns == "" {
			ns = es.Namespace
		}
		p := c.ref("Pod", ns, ep.TargetRef.Name, string(ep.TargetRef.UID), false)
		c.edge(Structural(svc, p, RelSelects, ScopeService, "EndpointSlice "+es.Name))
	}
	return c
}

// Ingress 贡献 Ingress → Service（routes_to）。
func Ingress(ing *networkingv1.Ingress) Contribution {
	c, self := generic("Ingress", ing)
	if self == "" {
		return c
	}
	add := func(b *networkingv1.IngressBackend, ev string) {
		if b == nil || b.Service == nil {
			return
		}
		s := c.ref("Service", ing.Namespace, b.Service.Name, "", false)
		c.edge(Structural(self, s, RelRoutesTo, ScopeService, ev))
	}
	add(ing.Spec.DefaultBackend, "defaultBackend")
	for _, r := range ing.Spec.Rules {
		if r.HTTP == nil {
			continue
		}
		for _, p := range r.HTTP.Paths {
			add(&p.Backend, "rule "+r.Host+p.Path)
		}
	}
	return c
}

// NetworkPolicyEdges 贡献 NetworkPolicy 推出的边（DESIGN §4.2），都是 egress_to：from 的 Pod 被允许访问 to 的 Pod，两端取顶层 owner。
//   - 出站规则：被策略选中的 Pod → 规则允许的对端 Pod，置信度 0.6。
//   - 入站规则：规则允许的来源 Pod → 被策略选中的 Pod，置信度 ConfPolicyAllowed（SreNautix ADR 0200）。数据库一侧按命名空间放行
//     （"允许 cchp-prod 访问 PostgreSQL"）是最常见的写法，只写出站时这条依赖看不到。
//
// ipBlock 对端不产生边；没有对端的规则（放行全部）也不产生边。入站规则里"命名空间内全部 Pod 互相放行"
// （策略与对端的 podSelector 都为空、对端不跨命名空间）不说明依赖，也不产生边：参考部署的观测命名空间一条这样的规则就有 650 对。
func NetworkPolicyEdges(lk Lookup, np *networkingv1.NetworkPolicy) Contribution {
	var c Contribution
	fail := func(field string, err error) Contribution {
		c.fail("NetworkPolicy", np.Namespace, np.Name, field+": "+err.Error())
		return c
	}
	roots := func(pods []*corev1.Pod) map[string]bool {
		out := map[string]bool{}
		for _, p := range pods {
			c.addRoot(lk, out, p)
		}
		return out
	}
	selSel, err := metav1.LabelSelectorAsSelector(&np.Spec.PodSelector)
	if err != nil {
		return fail("podSelector", err)
	}
	selected := roots(lk.Pods(np.Namespace, selSel))
	if len(selected) == 0 {
		return c
	}
	peers := func(list []networkingv1.NetworkPolicyPeer, field string) (map[string]bool, error) {
		out := map[string]bool{}
		for _, peer := range list {
			if peer.PodSelector == nil && peer.NamespaceSelector == nil {
				continue
			}
			namespaces := []string{np.Namespace}
			if peer.NamespaceSelector != nil {
				nsSel, err := metav1.LabelSelectorAsSelector(peer.NamespaceSelector)
				if err != nil {
					return nil, fmt.Errorf("%s namespaceSelector: %w", field, err)
				}
				namespaces = lk.Namespaces(nsSel)
			}
			podSel := labels.Everything()
			if peer.PodSelector != nil {
				podSel, err = metav1.LabelSelectorAsSelector(peer.PodSelector)
				if err != nil {
					return nil, fmt.Errorf("%s podSelector: %w", field, err)
				}
			}
			for _, ns := range namespaces {
				for k := range roots(lk.Pods(ns, podSel)) {
					out[k] = true
				}
			}
		}
		return out, nil
	}
	ev := "NetworkPolicy " + np.Namespace + "/" + np.Name
	if hasEgress(np) {
		for _, rule := range np.Spec.Egress {
			to, err := peers(rule.To, "egress")
			if err != nil {
				return fail("egress", err)
			}
			c.allow(selected, to, ConfNetworkPolicy, ev)
		}
	}
	if hasIngress(np) {
		everyone := emptySelector(&np.Spec.PodSelector)
		for _, rule := range np.Spec.Ingress {
			list := rule.From
			if everyone {
				list = nil
				for _, p := range rule.From {
					if p.NamespaceSelector != nil || p.PodSelector == nil || !emptySelector(p.PodSelector) {
						list = append(list, p)
					}
				}
			}
			from, err := peers(list, "ingress")
			if err != nil {
				return fail("ingress", err)
			}
			c.allow(from, selected, ConfPolicyAllowed, ev+" ingress")
		}
	}
	return c
}

// allow 为 from × to 的每一对不同的顶层 owner 加一条 egress_to 边；同一对已有边时保留置信度高的一条。
func (c *Contribution) allow(from, to map[string]bool, conf float64, ev string) {
	for _, s := range sortedKeys(from) {
		for _, d := range sortedKeys(to) {
			if s == d {
				continue
			}
			e := Edge{From: s, To: d, Relation: RelEgressTo, Provenance: ProvNetworkPolicy, Confidence: conf, Scope: ScopeService, Evidence: ev}
			dup := false
			for i, x := range c.Edges {
				if x.ID() == e.ID() {
					dup = true
					if conf > x.Confidence {
						c.Edges[i] = e
					}
					break
				}
			}
			if !dup {
				c.Edges = append(c.Edges, e)
			}
		}
	}
}

// addRoot 把 Pod 的顶层 owner 加入集合；键无法生成时记一个问题，跳过这个 Pod。
func (c *Contribution) addRoot(lk Lookup, set map[string]bool, p *corev1.Pod) {
	k, err := RootOwner(lk, "Pod", p.Namespace, p.Name)
	if err != nil {
		c.Problems = append(c.Problems, KeyProblem(err))
		return
	}
	set[k] = true
}

// PDB 贡献 PodDisruptionBudget 节点与 PDB → 被保护的顶层对象（protects，SreNautix ADR 0203）。
//
// 置信度 ConfProtects（0.5，低于归并阈值 τ）：驱逐被阻塞（disruptionsAllowed = 0）在 Pod 全部健康时同样成立，
// 不说明被保护的工作负载出了问题，PDB 的事件不并入工作负载的事件。全集群地图沿这条边把 PDB 的事件放到被保护的组件上。
func PDB(lk Lookup, p *policyv1.PodDisruptionBudget) Contribution {
	c, self := generic("PodDisruptionBudget", p)
	if self == "" || p.Spec.Selector == nil {
		return c
	}
	sel, err := metav1.LabelSelectorAsSelector(p.Spec.Selector)
	if err != nil {
		c.fail("PodDisruptionBudget", p.Namespace, p.Name, "spec.selector: "+err.Error())
		return c
	}
	targets := map[string]bool{}
	for _, pod := range lk.Pods(p.Namespace, sel) {
		c.addRoot(lk, targets, pod)
	}
	for _, t := range sortedKeys(targets) {
		e := Structural(self, t, RelProtects, ScopeService, "spec.selector")
		e.Confidence = ConfProtects
		c.edge(e)
	}
	return c
}

func hasIngress(np *networkingv1.NetworkPolicy) bool { return len(np.Spec.Ingress) > 0 }

func emptySelector(s *metav1.LabelSelector) bool {
	return len(s.MatchLabels) == 0 && len(s.MatchExpressions) == 0
}

func hasEgress(np *networkingv1.NetworkPolicy) bool {
	for _, t := range np.Spec.PolicyTypes {
		if t == networkingv1.PolicyTypeEgress {
			return true
		}
	}
	return len(np.Spec.Egress) > 0
}

func sortedKeys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// IsCSINodePlugin 判断 Pod 是否为 driver 的 CSI node plugin：带 node-driver-registrar 容器，且其参数里出现 driver 名称
// （kubelet 注册路径 /var/lib/kubelet/plugins/<driver>/csi.sock）。
func IsCSINodePlugin(pod *corev1.Pod, driver string) bool {
	for _, ct := range pod.Spec.Containers {
		if ct.Name != registrarContainer && !strings.Contains(ct.Image, registrarContainer) {
			continue
		}
		for _, a := range append(append([]string{}, ct.Command...), ct.Args...) {
			if strings.Contains(a, "/"+driver+"/") {
				return true
			}
		}
	}
	return false
}

// HasCSIRegistrar 判断 Pod 是否带 node-driver-registrar 容器。
func HasCSIRegistrar(pod *corev1.Pod) bool {
	for _, ct := range pod.Spec.Containers {
		if ct.Name == registrarContainer || strings.Contains(ct.Image, registrarContainer) {
			return true
		}
	}
	return false
}
