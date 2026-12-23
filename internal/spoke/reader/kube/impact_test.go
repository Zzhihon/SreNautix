package kube

import (
	"testing"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/utils/ptr"

	"github.com/Zzhihon/SreNautix/internal/spoke/reader/topology"
)

func TestSamePodInputs(t *testing.T) {
	a := &corev1.Pod{}
	a.Spec.Containers = []corev1.Container{{Name: "main", Image: "api"}}
	a.Status.ContainerStatuses = []corev1.ContainerStatus{{Name: "main", ImageID: "first"}}
	b := a.DeepCopy()
	b.Status.ContainerStatuses[0].RestartCount++
	b.Status.PodIP = "10.0.0.7"
	b.ResourceVersion = "2"
	if !samePodInputs(a, b) {
		t.Fatal("status-only change should not require extraction")
	}
	for name, change := range map[string]func(*corev1.Pod){
		"imageID":   func(p *corev1.Pod) { p.Status.ContainerStatuses[0].ImageID = "second" },
		"spec":      func(p *corev1.Pod) { p.Spec.Containers[0].Image = "next" },
		"labels":    func(p *corev1.Pod) { p.Labels = map[string]string{"app": "api"} },
		"owner":     func(p *corev1.Pod) { p.OwnerReferences = []metav1.OwnerReference{{Name: "api"}} },
		"recreated": func(p *corev1.Pod) { p.UID = "new" },
	} {
		next := b.DeepCopy()
		change(next)
		if samePodInputs(a, next) {
			t.Errorf("missed %s change", name)
		}
	}
}

// services 只回答 Service 是否存在；updateImpact 不使用其他查询。
type services struct {
	topology.Lookup
	names map[string]bool
}

func (s services) ServiceExists(namespace, name string) bool { return s.names[namespace+"/"+name] }

func TestUpdateImpact(t *testing.T) {
	lk := services{names: map[string]bool{"app/search": true, "app/cache": true}}
	check := func(name string, a, b metav1.Object, pods, sel bool) {
		t.Helper()
		p, s := updateImpact(lk, typed{affectsPods: true, affectsSel: true}, a, b)
		if p != pods || s != sel {
			t.Errorf("%s: got %t,%t want %t,%t", name, p, s, pods, sel)
		}
	}
	a := &corev1.Pod{}
	b := a.DeepCopy()
	b.Status.Phase = corev1.PodRunning
	check("status", a, b, false, false)
	b.Labels = map[string]string{"app": "web"}
	check("selector", a, b, false, true)
	b = a.DeepCopy()
	b.Spec.ServiceAccountName = "reader"
	check("Cilium", a, b, false, true)
	b = a.DeepCopy()
	b.OwnerReferences = []metav1.OwnerReference{{Kind: "ReplicaSet", Name: "web", Controller: ptr.To(true)}}
	check("owner", a, b, true, true)
	b = a.DeepCopy()
	b.UID = "replacement"
	check("recreate", a, b, true, true)
	b = a.DeepCopy()
	b.Spec.Containers = []corev1.Container{{Name: "csi-node-driver-registrar", Args: []string{"/plugins/a/csi.sock"}}}
	check("plugin added", a, b, true, false)
	check("plugin removed", b, a, true, false)
	c := b.DeepCopy()
	c.Spec.Containers[0].Args[0] = "/plugins/b/csi.sock"
	check("driver", b, c, true, false)
	c = b.DeepCopy()
	c.Spec.NodeName = "other"
	check("node", b, c, true, false)
	cm := &corev1.ConfigMap{ObjectMeta: metav1.ObjectMeta{Namespace: "app", Name: "config"}}
	next := cm.DeepCopy()
	next.ResourceVersion = "2"
	check("metadata", cm, next, false, false)
	next.Data = map[string]string{"progress": "step 3 of 8"}
	check("config without service", cm, next, false, false)
	linked := next.DeepCopy()
	linked.Data["upstream"] = "http://search.app.svc.cluster.local:9200/_bulk"
	check("service reference added", next, linked, true, false)
	check("service reference removed", linked, next, true, false)
	other := linked.DeepCopy()
	other.Data["upstream"] = "http://cache.app.svc.cluster.local:9200/_bulk"
	check("service reference replaced", linked, other, true, false)
	same := linked.DeepCopy()
	same.Data["upstream"] = "http://search.app.svc.cluster.local:9200/_count"
	same.Data["progress"] = "step 4 of 8"
	check("same service reference", linked, same, false, false)
	claim := &corev1.PersistentVolumeClaim{}
	bound := claim.DeepCopy()
	bound.Spec.VolumeName = "pv"
	check("binding", claim, bound, true, false)
	pv := &corev1.PersistentVolume{}
	volume := pv.DeepCopy()
	volume.Spec.CSI = &corev1.CSIPersistentVolumeSource{Driver: "driver"}
	check("CSI", pv, volume, true, false)
	ns := &corev1.Namespace{}
	n := ns.DeepCopy()
	n.Labels = map[string]string{"team": "ops"}
	check("namespace", ns, n, false, true)
	svc := &corev1.Service{}
	v := svc.DeepCopy()
	v.Spec.ClusterIP = "None"
	check("service", svc, v, false, false)
}
