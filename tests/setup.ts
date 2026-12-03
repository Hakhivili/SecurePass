import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// CI 上的机器比本机慢得多：默认 1 秒的等待在 antd 动画 + 异步 IPC 桩面前不够用，
// 曾经出现过「本机通过、CI 上 createItem 一次都没被调用」的假失败。
configure({ asyncUtilTimeout: 5_000 });

// 组件测试跑在 jsdom 里：每个用例结束后卸载已渲染的 React 树，
// 否则 antd 的 Portal（message/modal）会残留到下一个用例，造成重复元素。
afterEach(async () => {
  if (typeof document === 'undefined') return;
  const { cleanup } = await import('@testing-library/react');
  cleanup();
  document.body.innerHTML = '';
});
