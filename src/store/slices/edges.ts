import type { FlowNodeData, FlowEdgeData } from '../../types';
import type { FlowStore } from '../types';

import type { SliceDeps } from './deps';
import { refreshCompositeHidden } from '../compositeHelpers';
import { encodeCompositePort, decodeCompositePortPath, getNodeSize } from '../../lib/composite';
import { annotationTargetsEdge } from '../../lib/annotation';
import { createFlowEdge } from '../../lib/edge';
import { setEdgeArtifact, updateEdgeArtifact } from '../../lib/artifact';
import { findNodeById, findEdgeById } from '../../domain/graph/queries';
import { createDefaultNode, uid } from '../../types';

export function createEdgesSlice({ set, get }: SliceDeps): Partial<FlowStore> {
  return {
    removePort: (id, kind, portId) => {
      if (get().allLocked) return;
      const s = get();
      const node = findNodeById(s.nodes, id);
      if (!node) return;
      const list = kind === 'input' ? node.data.inputs : node.data.outputs;
      // 每个方向至少保留 1 个端口
      if (list.length <= 1) return;
      if (!list.some((p) => p.id === portId)) return;
      get().markHistory();
      const patch =
        kind === 'input'
          ? { inputs: list.filter((p) => p.id !== portId) }
          : { outputs: list.filter((p) => p.id !== portId) };
      set((s2) => ({
        nodes: s2.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
        // 删除连到该端口的连线(普通端口或塌缩聚合端口的 cid: 引用)
        edges: s2.edges.filter(
          (e) =>
            !(
              e.target === id &&
              (e.targetHandle === portId ||
                e.targetHandle === encodeCompositePort(id, portId) ||
                decodeCompositePortPath(e.targetHandle)?.portId === portId)
            ) &&
            !(
              e.source === id &&
              (e.sourceHandle === portId ||
                e.sourceHandle === encodeCompositePort(id, portId) ||
                decodeCompositePortPath(e.sourceHandle)?.portId === portId)
            ),
        ),
      }));
      refreshCompositeHidden(get, set);
    },

    updateEdge: (id, patch) => {
      if (get().allLocked) return;
      get().markHistory();
      set((s) => ({
        edges: s.edges.map((e) =>
          e.id === id
            ? {
                ...e,
                data: { ...(e.data ?? { label: '', artifact: null }), ...patch } as FlowEdgeData,
              }
            : e,
        ),
      }));
    },
    deleteEdge: (id) => {
      if (get().allLocked) return;
      get().markHistory();
      set((s) => ({
        edges: s.edges.filter((e) => e.id !== id),
        selected: s.selected?.kind === 'edge' && s.selected.id === id ? null : s.selected,
        annotations: s.annotations.filter((a) => !annotationTargetsEdge(a, id)),
      }));
    },
    insertNodeOnEdge: (edgeId, position) => {
      if (get().allLocked) return '';
      const s = get();
      const edge = findEdgeById(s.edges, edgeId);
      if (!edge) return '';
      const src = findNodeById(s.nodes, edge.source);
      const tgt = findNodeById(s.nodes, edge.target);
      get().markHistory();
      // 默认位置:两端节点中心连线的中点
      let pos = position;
      if (!pos && src && tgt) {
        const sw = getNodeSize(src).w;
        const sh = getNodeSize(src).h;
        const tw = getNodeSize(tgt).w;
        const th = getNodeSize(tgt).h;
        pos = {
          x: Math.round((src.position.x + sw / 2 + tgt.position.x + tw / 2) / 2 - 115),
          y: Math.round((src.position.y + sh / 2 + tgt.position.y + th / 2) / 2 - 60),
        };
      }
      const node = createDefaultNode(pos ?? { x: 80, y: 80 });
      // 内部画布 → 新节点加入所属组合
      let newNode = node;
      let compId: string | null = null;
      if (s.activeTabId !== 'main') {
        compId = s.activeTabId;
        const comp = findNodeById(s.nodes, compId);
        if (comp?.data?.composite) {
          newNode = !comp.data.composite.expanded ? { ...node, hidden: true } : node;
        }
      }
      // 原连线的说明 / 产物转移到上游连线
      const { label = '', artifact = null } = edge.data ?? {};
      const upstreamId = uid('edge');
      const downstreamId = uid('edge');
      const upstream = createFlowEdge(
        edge.source,
        edge.sourceHandle,
        newNode.id,
        'in_1',
        { label, artifact },
        upstreamId,
      );
      const downstream = createFlowEdge(newNode.id, 'out_1', edge.target, edge.targetHandle, undefined, downstreamId);
      set((st) => ({
        edges: st.edges.filter((e) => e.id !== edgeId).concat(upstream, downstream),
        nodes: compId
          ? st.nodes
              .map((n) =>
                n.id === compId
                  ? {
                      ...n,
                      data: {
                        ...n.data,
                        composite: {
                          ...(n.data.composite as NonNullable<FlowNodeData['composite']>),
                          childIds: [...n.data.composite!.childIds, newNode.id],
                        },
                      },
                    }
                  : n,
              )
              .concat(newNode)
          : st.nodes.concat(newNode),
        // 原连线的注释(连线 / 产物归属)一并转移到上游连线
        annotations: st.annotations.map((a) =>
          annotationTargetsEdge(a, edgeId) ? { ...a, target: { ...a.target, edgeId: upstreamId } } : a,
        ),
      }));
      if (compId) refreshCompositeHidden(get, set);
      // 选中新节点并进入标题编辑
      set({
        selected: { kind: 'node', id: newNode.id },
        pendingAutoEdit: { kind: 'node-title', id: newNode.id },
      });
      return newNode.id;
    },

    setArtifact: (edgeId, artifact) => {
      if (get().allLocked) return;
      get().markHistory();
      set((s) => ({
        edges: s.edges.map((e) => (e.id === edgeId ? setEdgeArtifact(e, artifact) : e)),
      }));
    },
    updateArtifact: (edgeId, patch) => {
      if (get().allLocked) return;
      get().markHistory();
      set((s) => ({
        edges: s.edges.map((e) => (e.id === edgeId ? updateEdgeArtifact(e, patch) : e)),
      }));
    },
  };
}
