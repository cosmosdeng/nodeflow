import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider, type NodeProps } from '@xyflow/react';
import { useGraphStore } from '../../store/graphStore';
import type { FlowNode, FlowNodeData } from '../../types';
import FlowNodeComponent from '../FlowNodeComponent';

function makeData(patch: Partial<FlowNodeData> = {}): FlowNodeData {
  return {
    label: '脚本撰写',
    description: '整理脚本',
    actor: 'human',
    locked: false,
    inputs: [{ id: 'in_1', name: '输入' }],
    outputs: [{ id: 'out_1', name: '输出' }],
    ...patch,
  } as unknown as FlowNodeData;
}

/** 组件内使用 React Flow 的 Handle,必须在 ReactFlowProvider 下渲染 */
function renderNode(data: FlowNodeData, selected = false) {
  const props = {
    id: 'n1',
    type: 'flow',
    data,
    selected,
    dragging: false,
    zIndex: 0,
    isConnectable: true,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
  } as unknown as NodeProps<FlowNode>;
  return render(
    <ReactFlowProvider>
      <FlowNodeComponent {...props} />
    </ReactFlowProvider>,
  );
}

describe('FlowNodeComponent', () => {
  it('渲染节点标题 / 描述 / 端口', () => {
    const { container } = renderNode(makeData());
    expect(container.textContent).toContain('脚本撰写');
    expect(container.textContent).toContain('整理脚本');
    expect(container.textContent).toContain('输入');
    expect(container.textContent).toContain('输出');
  });

  it('有归属时底部渲染归属徽标条(●参与方名 / ▍阶段名)', () => {
    useGraphStore.setState({
      participants: [{ id: 'p1', name: '导演', type: 'person' }],
      participantOrder: ['p1'],
      stages: [{ id: 's1', name: '前期筹备', x: 0, y: 0, width: 400, height: 300, nodeIds: [] }],
      stageOrder: ['s1'],
    });
    const { container } = renderNode(makeData({ participantId: 'p1', stageId: 's1' } as Partial<FlowNodeData>));
    const bar = container.querySelector('.node-ownership');
    expect(bar).not.toBeNull();
    const chips = bar!.querySelectorAll('.own-chip');
    expect(chips.length).toBe(2);
    expect(chips[0]).toHaveTextContent('导演');
    expect(chips[0].querySelector('.own-dot')).not.toBeNull();
    expect(chips[1]).toHaveTextContent('前期筹备');
    expect(chips[1].querySelector('.own-bar')).not.toBeNull();
  });

  it('无归属时不渲染归属徽标条', () => {
    const { container } = renderNode(makeData());
    expect(container.querySelector('.node-ownership')).toBeNull();
  });

  it('归属 id 在顺序表中缺失时(旧项目数据)徽标仍显示但无专属色', () => {
    useGraphStore.setState({
      participants: [{ id: 'p1', name: '导演', type: 'person' }],
      participantOrder: [],
      stages: [],
      stageOrder: [],
    });
    const { container } = renderNode(makeData({ participantId: 'p1' } as Partial<FlowNodeData>));
    const chip = container.querySelector('.own-chip');
    expect(chip).toHaveTextContent('导演');
  });

  it('端口总数 = 输入 + 输出(各渲染一个 Handle)', () => {
    const { container } = renderNode(makeData());
    expect(container.querySelectorAll('.react-flow__handle').length).toBe(2);
  });

  it('选中时根节点带选中样式', () => {
    const { container } = renderNode(makeData(), true);
    expect(container.querySelector('.nf-node')).toBeInTheDocument();
    expect(container.querySelector('.nf-node.selected')).not.toBeNull();
  });

  it('未选中时无选中样式', () => {
    const { container } = renderNode(makeData(), false);
    expect(container.querySelector('.nf-node.selected')).toBeNull();
  });

  it('锁定时不渲染端口删除按钮', () => {
    const lockedData = makeData({
      locked: true,
      inputs: [
        { id: 'in_1', name: '输入' },
        { id: 'in_2', name: '输入2' },
      ],
    });
    const { container } = renderNode(lockedData);
    expect(container.querySelectorAll('.nf-node .port-remove').length).toBe(0);
  });

  it('双击标题进入编辑(节点拖拽由外部处理)', () => {
    const { container } = renderNode(makeData());
    const title = container.querySelector('.node-title')!;
    fireEvent.doubleClick(title);
    expect(title).toHaveAttribute('contenteditable', 'true');
  });

  it('端口数量随数据变化', () => {
    const { container } = renderNode(
      makeData({
        inputs: [
          { id: 'in_1', name: '输入1' },
          { id: 'in_2', name: '输入2' },
        ],
        outputs: [{ id: 'out_1', name: '输出' }],
      }),
    );
    expect(container.querySelectorAll('.react-flow__handle').length).toBe(3);
  });
});

describe('FlowNodeComponent 与 store 联动', () => {
  it('删除端口按钮调用 removePort 移除对应端口', () => {
    const removePort = vi.fn();
    useGraphStore.setState({
      nodes: [
        {
          id: 'n1',
          type: 'flow',
          position: { x: 0, y: 0 },
          data: makeData({
            inputs: [
              { id: 'in_1', name: '输入1' },
              { id: 'in_2', name: '输入2' },
            ],
          }),
        } as unknown as FlowNode,
      ],
      edges: [],
      allLocked: false,
      removePort,
    });
    const { container } = renderNode(
      makeData({
        inputs: [
          { id: 'in_1', name: '输入1' },
          { id: 'in_2', name: '输入2' },
        ],
      }),
    );
    const removes = container.querySelectorAll('.port-remove');
    expect(removes.length).toBeGreaterThan(0);
    fireEvent.click(removes[0]);
    // removePort(节点 id, 方向, 端口 id)
    expect(removePort).toHaveBeenCalledWith('n1', 'input', 'in_1');
  });
});
