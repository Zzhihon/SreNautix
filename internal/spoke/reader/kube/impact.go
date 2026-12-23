package kube

import (
	"maps"
	"reflect"
	"slices"

	appsv1 "k8s.io/api/apps/v1"
	batchv1 "k8s.io/api/batch/v1"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"

	"github.com/Zzhihon/SreNautix/internal/spoke/reader/topology"
)

// topology.Pod 读取对象身份、标签、所有 owner、规格和运行时镜像 ID。
// PodIP、重启次数等仍由 informer 更新，墓碑从删除事件取值。
func samePodInputs(a, b *corev1.Pod) bool {
	if a.UID != b.UID || a.Namespace != b.Namespace || a.Name != b.Name || !maps.Equal(a.Labels, b.Labels) {
		return false
	}
	if len(a.Status.ContainerStatuses) != len(b.Status.ContainerStatuses) {
		return false
	}
	for i := range a.Status.ContainerStatuses {
		if a.Status.ContainerStatuses[i].ImageID != b.Status.ContainerStatuses[i].ImageID {
			return false
		}
	}
	return reflect.DeepEqual(a.OwnerReferences, b.OwnerReferences) && reflect.DeepEqual(&a.Spec, &b.Spec)
}

// updateImpact 只判断 Lookup 的其他消费者是否需要重算。
// 同名重建以及尚未列出依赖的类型沿用添加/删除时的完整传播范围。
func updateImpact(lk topology.Lookup, t typed, old, next metav1.Object) (pods, selectors bool) {
	if old.GetUID() != next.GetUID() || old.GetNamespace() != next.GetNamespace() || old.GetName() != next.GetName() {
		return t.affectsPods, t.affectsSel
	}
	switch b := next.(type) {
	case *corev1.Pod, *appsv1.ReplicaSet, *batchv1.Job:
		prev, had := controllerRef(old.GetOwnerReferences())
		curr, has := controllerRef(next.GetOwnerReferences())
		if had != has || prev != curr {
			return true, true
		}
		if pod, ok := b.(*corev1.Pod); ok {
			a := old.(*corev1.Pod)
			return pluginChanged(a, pod), !maps.Equal(a.Labels, pod.Labels) || a.Spec.ServiceAccountName != pod.Spec.ServiceAccountName
		}
		return false, false
	case *corev1.Namespace:
		return false, !maps.Equal(old.GetLabels(), b.Labels)
	case *corev1.Service:
		return false, false // ServiceExists 只查存在性
	case *corev1.ConfigMap:
		return topology.ConfigRefsChanged(lk, old.(*corev1.ConfigMap), b), false
	case *corev1.PersistentVolumeClaim:
		return old.(*corev1.PersistentVolumeClaim).Spec.VolumeName != b.Spec.VolumeName, false
	case *corev1.PersistentVolume:
		x, y := old.(*corev1.PersistentVolume).Spec.CSI, b.Spec.CSI
		return (x == nil) != (y == nil) || (x != nil && y != nil && x.Driver != y.Driver), false
	default:
		return t.affectsPods, t.affectsSel
	}
}

// 与 topology.IsCSINodePlugin 使用相同的输入。普通 Pod 不会被其他 Pod 当作 CSI 插件。
func pluginChanged(a, b *corev1.Pod) bool {
	if !topology.HasCSIRegistrar(a) && !topology.HasCSIRegistrar(b) {
		return false
	}
	return a.Spec.NodeName != b.Spec.NodeName || !slices.EqualFunc(a.Spec.Containers, b.Spec.Containers, func(x, y corev1.Container) bool {
		return x.Name == y.Name && x.Image == y.Image && slices.Equal(x.Command, y.Command) && slices.Equal(x.Args, y.Args)
	})
}
