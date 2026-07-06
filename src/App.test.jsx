import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from './App.jsx';

const runtimeServices = [
  {
    id: 'autoReply',
    label: '自动回复服务',
    state: 'ok',
    shortText: '运行',
    detail: '轮询正常，最近一次同步在刚刚'
  },
  {
    id: 'welinkCli',
    label: 'WeLinkCLI',
    state: 'warning',
    shortText: '认证',
    detail: '认证有效，建议过期前更新授权'
  },
  {
    id: 'codeAgent',
    label: 'CodeAgent',
    state: 'ok',
    shortText: '正常',
    detail: '最近一次 skill 调用成功'
  }
];

const baseConfig = {
  revision: 'cfg_00042',
  userAccount: 'E06231',
  replyTiming: {
    mode: 'away',
    awayMinutes: 5
  },
  defaultSkill: '通用回复 skill',
  replySuffix: '',
  persistLogs: true,
  llm: {
    provider: 'openai-compatible',
    model: 'gpt-4.1-mini',
    baseUrl: 'https://llm.example.internal/v1',
    temperature: 0.2,
    maxTokens: 2048,
    timeoutMs: 60000,
    apiKeyRef: 'secret:digital-life-llm'
  },
  effectiveScopes: [
    {
      scopeId: 'group:9283771',
      type: 'group',
      displayName: '产品推进群',
      enabled: true,
      skill: '项目推进 skill'
    },
    {
      scopeId: 'private:E10428',
      type: 'private',
      displayName: '王明',
      enabled: true,
      skill: '客户跟进 skill'
    },
    {
      scopeId: 'group:8821006',
      type: 'group',
      displayName: '客户问题群',
      enabled: true,
      skill: ''
    },
    {
      scopeId: 'private:E08319',
      type: 'private',
      displayName: '赵同学',
      enabled: false,
      skill: ''
    },
    {
      scopeId: 'group:7710293',
      type: 'group',
      displayName: '研发协作群',
      enabled: true,
      skill: '技术澄清 skill'
    }
  ]
};

const skillItems = [
  { id: '通用回复 skill', label: '通用回复 skill', source: 'local' },
  { id: '项目推进 skill', label: '项目推进 skill', source: 'local' },
  { id: '客户跟进 skill', label: '客户跟进 skill', source: 'local' },
  { id: '技术澄清 skill', label: '技术澄清 skill', source: 'local' }
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeLogs(startSequence, count) {
  const levels = ['INFO', 'SUCCESS', 'INFO', 'WARN', 'INFO', 'SUCCESS', 'ERROR'];
  const messages = [
    'fetched new messages for group:9283771',
    'packed recent messages and memory items',
    'skill 项目推进 returned draft',
    'pricing and schedule phrase detected, draft requires approval',
    'draft stored for private:E08319, not sent',
    'sent reply to group:9283771',
    'memory lookup timeout, retry scheduled'
  ];

  return Array.from({ length: count }, (_, index) => {
    const sequence = startSequence + index;
    return {
      id: `log_${sequence}`,
      sequence,
      timestamp: `2026-07-05T17:${String(Math.floor(index / 12) % 60).padStart(2, '0')}:${String(
        (index * 7) % 60
      ).padStart(2, '0')}.000Z`,
      level: levels[index % levels.length],
      message: `#${sequence} ${messages[index % messages.length]}`,
      source: 'poller',
      scopeId: 'group:9283771',
      traceId: `trace_${sequence}`
    };
  });
}

function logPage(items, overrides = {}) {
  return {
    items,
    limit: 200,
    hasMoreBefore: false,
    beforeCursor: null,
    latestSequence: items.at(-1)?.sequence ?? null,
    ...overrides
  };
}

function createJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => clone(body),
    text: async () => JSON.stringify(body)
  };
}

function installFetchMock() {
  let currentConfig = clone(baseConfig);
  const latestLogs = logPage(makeLogs(321, 200), {
    hasMoreBefore: true,
    beforeCursor: 'seq:321',
    latestSequence: 520
  });
  const olderLogs = logPage(makeLogs(121, 200), {
    hasMoreBefore: true,
    beforeCursor: 'seq:121',
    latestSequence: 320
  });
  const searchLogs = logPage([
    {
      id: 'log_900',
      sequence: 900,
      timestamp: '2026-07-05T17:50:00.000Z',
      level: 'ERROR',
      message: '#900 memory lookup timeout, retry scheduled',
      source: 'memory',
      scopeId: 'group:9283771',
      traceId: 'trace_900'
    }
  ]);

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input, options = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url, 'http://localhost');
      const method = options.method ?? 'GET';

      if (url.pathname === '/api/console/bootstrap' && method === 'GET') {
        return createJsonResponse({
          serverTime: '2026-07-05T17:12:23.381Z',
          config: currentConfig,
          runtime: {
            autoReplyPaused: false,
            services: runtimeServices
          },
          skills: skillItems,
          logs: latestLogs
        });
      }

      if (url.pathname === '/api/logs' && method === 'GET') {
        if (url.searchParams.get('query')) {
          return createJsonResponse(searchLogs);
        }

        if (url.searchParams.get('before') === 'seq:321') {
          return createJsonResponse(olderLogs);
        }

        return createJsonResponse(latestLogs);
      }

      if (url.pathname === '/api/runtime/auto-reply' && method === 'PUT') {
        const body = JSON.parse(options.body);
        return createJsonResponse({
          autoReplyPaused: body.paused,
          services: [
            {
              id: 'autoReply',
              label: '自动回复服务',
              state: body.paused ? 'paused' : 'ok',
              shortText: body.paused ? '暂停' : '运行',
              detail: body.paused ? '自动回复已暂停，轮询仍保持就绪' : '轮询正常，最近一次同步在刚刚'
            }
          ]
        });
      }

      if (url.pathname === '/api/config' && method === 'GET') {
        return createJsonResponse({ config: currentConfig });
      }

      if (url.pathname === '/api/config' && method === 'PUT') {
        const body = JSON.parse(options.body);
        currentConfig = {
          ...currentConfig,
          ...body,
          replyTiming: body.replyTiming ?? currentConfig.replyTiming,
          llm: body.llm ?? currentConfig.llm,
          effectiveScopes: body.effectiveScopes ?? currentConfig.effectiveScopes,
          revision: 'cfg_00043'
        };
        return createJsonResponse({ config: currentConfig });
      }

      throw new Error(`Unhandled fetch: ${method} ${url.pathname}${url.search}`);
    })
  );

  vi.stubGlobal('EventSource', undefined);
}

function getFetchCalls(pathname, method = 'GET') {
  return globalThis.fetch.mock.calls.filter(([input, options = {}]) => {
    const url = new URL(typeof input === 'string' ? input : input.url, 'http://localhost');
    return url.pathname === pathname && (options.method ?? 'GET') === method;
  });
}

async function renderLoaded() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText('产品推进群');
  return user;
}

describe('AutoReplyConsole', () => {
  const versionedApiPrefix = ['/api', 'v1'].join('/');

  beforeEach(() => {
    installFetchMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('uses unversioned API contract paths in code and SDD', async () => {
    await renderLoaded();

    expect(getFetchCalls('/api/console/bootstrap')).toHaveLength(1);
    expect(globalThis.fetch.mock.calls.every(([input]) => !String(input).includes(versionedApiPrefix))).toBe(true);

    const appSource = readFileSync(`${process.cwd()}/src/App.jsx`, 'utf8');
    const sdd = readFileSync(`${process.cwd()}/docs/auto-reply-console-sdd.md`, 'utf8');
    expect(appSource).toContain("const API_BASE = '/api';");
    expect(appSource).not.toContain(versionedApiPrefix);
    expect(sdd).toContain('GET /api/console/bootstrap');
    expect(sdd).not.toContain(versionedApiPrefix);
  });

  test('shows the operations page with service status, config pane, and a 200-log window', async () => {
    await renderLoaded();

    expect(screen.getByTestId('app-shell')).toHaveAttribute('data-theme', 'moss-control');
    expect(screen.queryByRole('heading', { name: '运行台' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '运行概览' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('关键指标')).not.toBeInTheDocument();
    expect(screen.getByTestId('ops-workbench')).toHaveAttribute('data-layout', 'single-screen');
    expect(screen.getByText('数字生命')).toBeInTheDocument();
    expect(screen.queryByText('数字生命自动回复体')).not.toBeInTheDocument();
    expect(screen.queryByText('会话记忆 / agent 回复 / 运行态')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('主导航')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '运行台' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '配置台' })).not.toBeInTheDocument();
    const topStatus = within(screen.getByTestId('topbar')).getByLabelText('数字生命运行态');
    expect(topStatus).toHaveAttribute('data-density', 'compact');
    expect(within(screen.getByTestId('ops-workbench')).queryByLabelText('数字生命运行态')).not.toBeInTheDocument();
    expect(within(topStatus).queryByText('默认工作区')).not.toBeInTheDocument();
    expect(within(topStatus).getByText('自动回复服务')).toBeInTheDocument();
    expect(within(topStatus).getByText('运行')).toBeInTheDocument();
    expect(within(topStatus).getByText('WeLinkCLI')).toBeInTheDocument();
    expect(within(topStatus).getByText('认证')).toBeInTheDocument();
    expect(within(topStatus).getByText('CodeAgent')).toBeInTheDocument();
    expect(within(topStatus).getByText('正常')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('自动回复服务：运行中')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('WeLinkCLI：需关注')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('CodeAgent：运行中')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '导入配置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '导出配置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '暂停滚动' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '暂停自动回复' })).toHaveClass('brand-control');
    expect(screen.getByRole('button', { name: '暂停自动回复' })).toHaveAttribute('aria-pressed', 'false');

    const opsLayout = screen.getByTestId('ops-workbench').querySelector('.ops-layout');
    expect(opsLayout.firstElementChild).toHaveClass('log-pane');
    expect(opsLayout.lastElementChild).toHaveClass('config-pane');

    expect(screen.queryByRole('heading', { name: '关注会话' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('watchlist')).not.toBeInTheDocument();
    expect(screen.getByText('配置台')).toBeInTheDocument();
    expect(screen.queryByText('config.json')).not.toBeInTheDocument();
    expect(screen.queryByText('4 个对象生效')).not.toBeInTheDocument();
    expect(screen.queryByText('1 个使用默认 skill')).not.toBeInTheDocument();
    expect(screen.queryByText('校验提醒 1 条')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '校验路由' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存配置' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '全局规则' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '启动规则' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '默认回复能力' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '会话' })).toBeInTheDocument();
    expect(screen.getByText('产品推进群')).toBeInTheDocument();
    expect(screen.getByText('group:9283771')).toBeInTheDocument();
    expect(screen.getByLabelText('默认使用的 skill')).toHaveValue('通用回复 skill');
    expect(screen.getByLabelText('回复后缀')).toHaveValue('');
    expect(screen.getByLabelText('回复后缀')).toHaveAttribute('placeholder', '不填写则不追加');
    expect(screen.getByRole('switch', { name: '日志持久化' })).toHaveAttribute('aria-checked', 'true');

    expect(screen.getByTestId('log-window-summary')).toHaveTextContent('最近 200 条');
    expect(screen.getAllByTestId('log-row')).toHaveLength(200);
    expect(screen.queryByText('来源')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/source/)).not.toBeInTheDocument();
  });

  test('uses the brand control to pause and resume automatic replies through the runtime API', async () => {
    const user = await renderLoaded();

    const pauseControl = screen.getByRole('button', { name: '暂停自动回复' });
    expect(pauseControl).toHaveClass('brand-control');

    await user.click(pauseControl);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '启动自动回复' })).toHaveAttribute('aria-pressed', 'true');
    });

    const topStatus = within(screen.getByTestId('topbar')).getByLabelText('数字生命运行态');
    expect(within(topStatus).getByText('暂停')).toBeInTheDocument();
    expect(within(topStatus).getByText('WeLinkCLI')).toBeInTheDocument();
    expect(within(topStatus).getByText('CodeAgent')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('自动回复服务：已暂停')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '暂停自动回复' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '启动自动回复' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '暂停自动回复' })).toHaveAttribute('aria-pressed', 'false');
    });
    expect(within(topStatus).getByText('运行')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('自动回复服务：运行中')).toBeInTheDocument();

    const runtimeCalls = getFetchCalls('/api/runtime/auto-reply', 'PUT');
    expect(runtimeCalls).toHaveLength(2);
    expect(JSON.parse(runtimeCalls[0][1].body)).toEqual({ paused: true });
    expect(JSON.parse(runtimeCalls[1][1].body)).toEqual({ paused: false });
  });

  test('renders log rows without divider lines between entries', () => {
    const styles = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');
    const logRowRules = [...styles.matchAll(/(?:^|\n)\.log-row\s*\{[^}]*\}/g)].map(
      (match) => match[0]
    );
    const logRowRule = logRowRules.at(-1) ?? '';
    const logGridRule = styles.match(/(?:^|\n)\.log-header,\n\.log-row\s*\{[^}]*\}/)?.[0] ?? '';
    const levelRule = styles.match(/(?:^|\n)\.level\s*\{[^}]*\}/)?.[0] ?? '';
    const messageRule = styles.match(/(?:^|\n)\.message\s*\{[^}]*\}/)?.[0] ?? '';

    expect(logRowRule).toContain('border-bottom: 0;');
    expect(logRowRule).not.toMatch(/border-bottom:\s*1px/);
    expect(logGridRule).toContain('grid-template-columns: 76px 58px minmax(0, 1fr);');
    expect(levelRule).toContain('min-width: 52px;');
    expect(levelRule).toContain('font-size: 10px;');
    expect(messageRule).toContain('white-space: normal;');
    expect(messageRule).toContain('overflow-wrap: anywhere;');
  });

  test('uses a white MOSS-inspired operations palette with a restrained control-grid treatment', () => {
    const styles = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');
    const rootRule = styles.match(/:root\s*\{[^}]*\}/)?.[0] ?? '';
    const bodyRule = styles.match(/body\s*\{[^}]*\}/)?.[0] ?? '';
    const topbarRule = styles.match(/(?:^|\n)\.topbar\s*\{[^}]*\}/)?.[0] ?? '';
    const topStatusRule = styles.match(/(?:^|\n)\.top-status\s*\{[^}]*\}/)?.[0] ?? '';
    const runtimeOptionsRule = styles.match(/(?:^|\n)\.runtime-options\s*\{[^}]*\}/)?.[0] ?? '';
    const replyTimingRule = styles.match(/(?:^|\n)\.reply-timing\s*\{[^}]*\}/)?.[0] ?? '';
    const controlLabelRules = [...styles.matchAll(/(?:^|\n)\.control-label\s*\{[^}]*\}/g)].map(
      (match) => match[0]
    );
    const controlLabelRule = controlLabelRules.at(-1) ?? '';
    const brandMarkRule = styles.match(/(?:^|\n)\.brand-mark::after\s*\{[^}]*\}/)?.[0] ?? '';
    const dangerRule = styles.match(/button\.danger\s*\{[^}]*\}/)?.[0] ?? '';

    expect(rootRule).toContain('--paper: #F6F8FA;');
    expect(rootRule).toContain('--surface: #FFFFFF;');
    expect(rootRule).toContain('--moss-red: #B72A32;');
    expect(rootRule).toContain('--jade: #098D64;');
    expect(bodyRule).toContain('background: var(--paper);');
    expect(topbarRule).toContain('grid-template-columns: auto minmax(0, 1fr) auto;');
    expect(topStatusRule).toContain('justify-self: end;');
    expect(runtimeOptionsRule).toContain('grid-template-columns: 1fr;');
    expect(replyTimingRule).toContain('grid-template-columns: 64px minmax(112px, auto) 118px;');
    expect(controlLabelRule).toContain('white-space: nowrap;');
    expect(styles).toContain('.app-shell::before');
    expect(brandMarkRule).toContain('#F05B55');
    expect(dangerRule).toContain('rgba(183, 42, 50, 0.08)');
  });

  test('pauses log following when the user scrolls away from the bottom and resumes at the bottom', async () => {
    await renderLoaded();

    const logWindow = screen.getByTestId('log-window');
    Object.defineProperty(logWindow, 'scrollHeight', {
      configurable: true,
      value: 2000
    });
    Object.defineProperty(logWindow, 'clientHeight', {
      configurable: true,
      value: 400
    });
    Object.defineProperty(logWindow, 'scrollTop', {
      configurable: true,
      value: 900,
      writable: true
    });

    expect(logWindow).toHaveAttribute('data-auto-scroll', 'following');

    fireEvent.scroll(logWindow);

    await waitFor(() => {
      expect(logWindow).toHaveAttribute('data-auto-scroll', 'paused');
    });

    logWindow.scrollTop = 1600;
    fireEvent.scroll(logWindow);

    await waitFor(() => {
      expect(logWindow).toHaveAttribute('data-auto-scroll', 'following');
    });
  });

  test('loads older logs when requested without dropping the current log window', async () => {
    const user = await renderLoaded();

    await user.click(screen.getByRole('button', { name: '加载更早日志' }));

    await waitFor(() => {
      expect(screen.getByTestId('log-window-summary')).toHaveTextContent('已加载 400 条');
    });
    expect(screen.getAllByTestId('log-row')).toHaveLength(400);
    expect(screen.getByText(/#181/)).toBeInTheDocument();

    const logCalls = getFetchCalls('/api/logs');
    expect(logCalls.some(([input]) => String(input).includes('before=seq%3A321'))).toBe(true);
  });

  test('searches logs through the logs API', async () => {
    const user = await renderLoaded();

    await user.type(screen.getByPlaceholderText('搜索日志关键字、groupId、traceId'), 'timeout');

    await waitFor(() => {
      expect(screen.getByText(/#900 memory lookup timeout/)).toBeInTheDocument();
    });

    const logSearchCalls = getFetchCalls('/api/logs').filter(([input]) => String(input).includes('query='));
    expect(logSearchCalls.at(-1)[0]).toContain('query=timeout');
    expect(screen.getAllByTestId('log-row')).toHaveLength(1);
  });

  test('loads older logs automatically when the log window scrolls to the top', async () => {
    await renderLoaded();

    const logWindow = screen.getByTestId('log-window');
    Object.defineProperty(logWindow, 'scrollHeight', {
      configurable: true,
      value: 2400
    });
    Object.defineProperty(logWindow, 'scrollTop', {
      configurable: true,
      value: 0,
      writable: true
    });

    fireEvent.scroll(logWindow);

    await waitFor(() => {
      expect(screen.getByTestId('log-window-summary')).toHaveTextContent('已加载 400 条');
    });
    expect(screen.getAllByTestId('log-row')).toHaveLength(400);
    expect(screen.getByText(/#181/)).toBeInTheDocument();
  });

  test('embeds configuration in the operations screen instead of a separate config page', async () => {
    await renderLoaded();

    expect(screen.getByTestId('config-workbench')).toHaveAttribute('data-layout', 'side-pane');
    expect(screen.getByLabelText('配置状态')).toBeInTheDocument();
    expect(screen.getByLabelText('全局配置')).toBeInTheDocument();
    expect(screen.getByLabelText('生效对象')).toBeInTheDocument();
    expect(screen.queryByLabelText('路由统计')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('关注会话筛选')).not.toBeInTheDocument();
  });

  test('edits key config fields from the side config pane and saves through the config API', async () => {
    const user = await renderLoaded();

    expect(screen.getByTestId('config-workbench')).toHaveAttribute('data-layout', 'side-pane');
    expect(screen.getByLabelText('配置状态')).toBeInTheDocument();
    expect(screen.queryByText('身份识别')).not.toBeInTheDocument();
    expect(screen.getByText('工号')).toBeInTheDocument();
    expect(screen.queryByText('工号(带首字母)')).not.toBeInTheDocument();
    expect(screen.queryByText('关闭后，新消息会立即进入回复流程。')).not.toBeInTheDocument();
    expect(screen.queryByText('当前阈值')).not.toBeInTheDocument();
    expect(screen.getByLabelText('userAccount')).toHaveValue('E06231');
    const timingGroup = screen.getByRole('group', { name: '回复时机' });
    const immediateButton = within(timingGroup).getByRole('button', { name: '立即' });
    const awayButton = within(timingGroup).getByRole('button', { name: '离开后' });
    const awayMinutesInput = screen.getByLabelText('离开多久后开始自动回复');
    const persistLogsSwitch = screen.getByRole('switch', { name: '日志持久化' });
    expect(screen.queryByRole('switch', { name: '离开电脑后自动回复' })).not.toBeInTheDocument();
    expect(awayButton).toHaveAttribute('aria-pressed', 'true');
    expect(immediateButton).toHaveAttribute('aria-pressed', 'false');
    expect(awayMinutesInput).toBeEnabled();
    expect(persistLogsSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('离开后')).toBeInTheDocument();
    await user.click(immediateButton);
    expect(immediateButton).toHaveAttribute('aria-pressed', 'true');
    expect(awayButton).toHaveAttribute('aria-pressed', 'false');
    expect(awayMinutesInput).toBeDisabled();
    await user.click(awayButton);
    expect(awayButton).toHaveAttribute('aria-pressed', 'true');
    expect(awayMinutesInput).toBeEnabled();
    await user.clear(awayMinutesInput);
    await user.type(awayMinutesInput, '8');
    const defaultSkillInput = screen.getByLabelText('默认使用的 skill');
    await user.clear(defaultSkillInput);
    await user.type(defaultSkillInput, '报价审批 skill');
    const replySuffixInput = screen.getByLabelText('回复后缀');
    await user.type(replySuffixInput, ' -- 数字生命');
    await user.click(persistLogsSwitch);

    expect(screen.getByText('未保存')).toBeInTheDocument();
    expect(awayMinutesInput).toHaveValue('8');
    expect(defaultSkillInput).toHaveValue('报价审批 skill');
    expect(replySuffixInput).toHaveValue(' -- 数字生命');
    expect(persistLogsSwitch).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() => {
      expect(getFetchCalls('/api/config', 'PUT')).toHaveLength(1);
    });
    const saveBody = JSON.parse(getFetchCalls('/api/config', 'PUT')[0][1].body);
    expect(saveBody).toMatchObject({
      revision: 'cfg_00042',
      userAccount: 'E06231',
      replyTiming: {
        mode: 'away',
        awayMinutes: 8
      },
      defaultSkill: '报价审批 skill',
      replySuffix: ' -- 数字生命',
      persistLogs: false
    });
    await waitFor(() => {
      expect(screen.getByText('已保存')).toBeInTheDocument();
    });
  });

  test('configures enabled conversations and the default fallback skill', async () => {
    const user = await renderLoaded();

    expect(screen.getByLabelText('默认使用的 skill')).toHaveValue('通用回复 skill');

    const scopeList = screen.getByTestId('effective-scope-list');
    expect(within(scopeList).getByText('产品推进群')).toBeInTheDocument();
    expect(within(scopeList).getByText('group:9283771')).toBeInTheDocument();
    expect(scopeList.querySelector('.type-icon')).not.toBeInTheDocument();
    expect(within(scopeList).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(scopeList).getByRole('switch', { name: '产品推进群 自动回复' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(within(scopeList).getByRole('switch', { name: '赵同学 自动回复' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    const customerGroupSkill = within(scopeList).getByLabelText('客户问题群 skill');
    expect(customerGroupSkill).toHaveAttribute('list', 'skill-options');
    expect(customerGroupSkill).toHaveAttribute('placeholder', '使用默认 skill');
    expect(customerGroupSkill).toHaveValue('');
    expect(within(scopeList).queryByText('实际使用')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('默认：通用回复 skill')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('自动回复')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('群聊 / 私聊')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('skill 路由')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('群聊')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('私聊')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('搜索 groupId、工号、skill')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新增路由' })).not.toBeInTheDocument();

    await user.type(customerGroupSkill, '售后支持 skill');
    expect(customerGroupSkill).toHaveValue('售后支持 skill');

    await user.click(within(scopeList).getByRole('switch', { name: '赵同学 自动回复' }));

    expect(within(scopeList).getByRole('switch', { name: '赵同学 自动回复' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByText('未保存')).toBeInTheDocument();
  });
});
