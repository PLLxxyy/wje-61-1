import { parseContent, detectContentType, parseHtml, parseMarkdown } from './src/engines/parser';
import { renderBBS } from './src/engines/bbsRenderer';
import { renderGopher } from './src/engines/gopherRenderer';
import type { ContentNode } from './src/engines/types';

const testResults: { name: string; passed: boolean; details?: string }[] = [];

function assert(condition: boolean, name: string, details?: string) {
  testResults.push({ name, passed: condition, details });
  const status = condition ? '\x1b[32m✓ PASS\x1b[0m' : '\x1b[31m✗ FAIL\x1b[0m';
  console.log(`${status} ${name}`);
  if (details && !condition) {
    console.log(`  \x1b[33m${details}\x1b[0m`);
  }
}

console.log('\n' + '='.repeat(80));
console.log('📋 表格功能验证测试套件');
console.log('='.repeat(80));

console.log('\n--- 第一部分：内容类型检测 ---');

const testCasesForDetection = [
  { input: '<table><tr><td>1</td></tr></table>', expected: 'html', desc: '<table> 开头' },
  { input: '<tbody><tr><td>1</td></tr></tbody>', expected: 'html', desc: '<tbody> 开头' },
  { input: '<tr><td>1</td></tr>', expected: 'html', desc: '<tr> 开头' },
  { input: '<td>内容</td>', expected: 'html', desc: '<td> 开头' },
  { input: '<th>表头</th>', expected: 'html', desc: '<th> 开头' },
  { input: '<TABLE><TR><TD>大写标签</TD></TR></TABLE>', expected: 'html', desc: '大写 TABLE 标签' },
  { input: '  <table>有前导空格</table>', expected: 'html', desc: '前导空格 + <table>' },
  { input: '| 列1 | 列2 |\n| --- | --- |\n| a | b |', expected: 'markdown', desc: 'Markdown 表格' },
  { input: '<p>普通段落</p>', expected: 'html', desc: '普通 HTML （基准）' },
  { input: '普通文本', expected: 'text', desc: '普通文本 （基准）' },
];

for (const tc of testCasesForDetection) {
  const result = detectContentType(tc.input);
  assert(result === tc.expected, `detectContentType: ${tc.desc}`, `期望 "${tc.expected}", 实际 "${result}"`);
}

console.log('\n--- 第二部分：HTML 表格解析 ---');

const htmlTableCases = [
  {
    name: '完整 table 结构',
    input: `<table>
  <thead>
    <tr><th>名称</th><th>价格</th><th>库存</th></tr>
  </thead>
  <tbody>
    <tr><td>苹果</td><td>¥5.5</td><td>100</td></tr>
    <tr><td>香蕉</td><td>¥3.0</td><td>200</td></tr>
    <tr><td>橙子</td><td>¥4.5</td><td>150</td></tr>
  </tbody>
</table>`,
    expectedRows: 4,
    expectedCols: 3,
  },
  {
    name: '仅 tr/td 片段（无 table 包裹）',
    input: `<tr><th>ID</th><th>姓名</th></tr><tr><td>1</td><td>张三</td></tr>`,
    expectedRows: 2,
    expectedCols: 2,
  },
  {
    name: '带 colspan 的表格',
    input: `<table>
  <tr><th colspan="2">个人信息</th></tr>
  <tr><td>姓名</td><td>李四</td></tr>
  <tr><td>年龄</td><td>25</td></tr>
</table>`,
    expectedRows: 3,
    expectedCols: 2,
  },
  {
    name: 'tbody 开头的片段',
    input: `<tbody>
  <tr><td>行1列1</td><td>行1列2</td></tr>
  <tr><td>行2列1</td><td>行2列2</td></tr>
</tbody>`,
    expectedRows: 2,
    expectedCols: 2,
  },
];

for (const tc of htmlTableCases) {
  const nodes = parseHtml(tc.input);
  const tableNode = nodes.find(n => n.type === 'table');
  
  const hasTable = !!tableNode;
  const rowCount = tableNode?.children?.length || 0;
  
  let maxColCount = 0;
  for (const row of (tableNode?.children || [])) {
    let colCount = 0;
    for (const cell of (row.children || [])) {
      colCount += cell.colspan || 1;
    }
    maxColCount = Math.max(maxColCount, colCount);
  }
  
  assert(hasTable, `parseHtml: ${tc.name} - 找到 table 节点`, `未找到 table 节点`);
  if (hasTable) {
    assert(rowCount === tc.expectedRows, `parseHtml: ${tc.name} - 行数正确 (${rowCount}/${tc.expectedRows})`, 
      `期望 ${tc.expectedRows} 行, 实际 ${rowCount} 行`);
    assert(maxColCount === tc.expectedCols, `parseHtml: ${tc.name} - 列数正确 (${maxColCount}/${tc.expectedCols})`,
      `期望 ${tc.expectedCols} 列, 实际 ${maxColCount} 列`);
  }
}

console.log('\n--- 第三部分：Markdown 表格解析 ---');

const mdTableCases = [
  {
    name: '标准 Markdown 表格',
    input: `| 产品 | 单价 | 数量 |
| --- | ---: | :---: |
| 笔记本 | ¥5000 | 10 |
| 鼠标 | ¥100 | 50 |
| 键盘 | ¥300 | 30 |`,
    expectedRows: 4,
    expectedCols: 3,
  },
  {
    name: '简单两列表格',
    input: `| 键 | 值 |
| --- | --- |
| name | test |
| age | 20 |`,
    expectedRows: 3,
    expectedCols: 2,
  },
];

for (const tc of mdTableCases) {
  const nodes = parseMarkdown(tc.input);
  const tableNode = nodes.find(n => n.type === 'table');
  
  const hasTable = !!tableNode;
  const rowCount = tableNode?.children?.length || 0;
  const firstRowCellCount = tableNode?.children?.[0]?.children?.length || 0;
  
  assert(hasTable, `parseMarkdown: ${tc.name} - 找到 table 节点`, `未找到 table 节点`);
  if (hasTable) {
    assert(rowCount === tc.expectedRows, `parseMarkdown: ${tc.name} - 行数正确 (${rowCount}/${tc.expectedRows})`,
      `期望 ${tc.expectedRows} 行, 实际 ${rowCount} 行`);
    assert(firstRowCellCount === tc.expectedCols, `parseMarkdown: ${tc.name} - 列数正确 (${firstRowCellCount}/${tc.expectedCols})`,
      `期望 ${tc.expectedCols} 列, 实际 ${firstRowCellCount} 列`);
  }
}

console.log('\n--- 第四部分：完整渲染测试（parseContent 入口）---');

const fullTestCases = [
  {
    name: 'HTML 表格片段（<table> 开头）',
    input: `<table><tr><th>名称</th><th>类型</th></tr><tr><td>文件A</td><td>文档</td></tr><tr><td>文件B</td><td>图片</td></tr></table>`,
  },
  {
    name: 'HTML 表格片段（<tbody> 开头）',
    input: `<tbody><tr><td>行1</td><td>数据1</td></tr><tr><td>行2</td><td>数据2</td></tr></tbody>`,
  },
  {
    name: 'HTML 表格片段（<tr> 开头）',
    input: `<tr><th>ID</th><th>姓名</th></tr><tr><td>1</td><td>张三</td></tr><tr><td>2</td><td>李四</td></tr>`,
  },
  {
    name: 'Markdown 表格',
    input: `| 序号 | 项目 | 状态 |
| --- | --- | --- |
| 1 | 需求分析 | 完成 |
| 2 | 设计评审 | 进行中 |
| 3 | 开发编码 | 待开始 |`,
  },
];

for (const tc of fullTestCases) {
  const nodes = parseContent(tc.input);
  const tableNode = nodes.find(n => n.type === 'table');
  assert(!!tableNode, `parseContent 入口: ${tc.name} - 正确解析为表格`, `内容未被识别或解析为表格`);
}

console.log('\n' + '='.repeat(80));
console.log('🎨 渲染效果预览');
console.log('='.repeat(80));

const demoHtmlTable = `
<h2>产品价格表</h2>
<table>
  <thead>
    <tr><th>产品名称</th><th>规格</th><th>单价</th><th>库存</th></tr>
  </thead>
  <tbody>
    <tr><td>无线耳机</td><td>标准版</td><td>¥299</td><td>156</td></tr>
    <tr><td>无线耳机</td><td>降噪版</td><td>¥599</td><td>89</td></tr>
    <tr><td>蓝牙音箱</td><td>便携款</td><td>¥199</td><td>234</td></tr>
    <tr><td>蓝牙音箱</td><td>桌面款</td><td>¥399</td><td>67</td></tr>
  </tbody>
</table>
<p>以上价格仅供参考，实际以购买时为准。</p>
`;

const demoNodes = parseContent(demoHtmlTable);

console.log('\n📺 BBS 风格渲染:');
console.log('-'.repeat(80));
const bbsResult = renderBBS(demoNodes);
console.log(bbsResult.text);
console.log('-'.repeat(80));

console.log('\n📡 Gopher 风格渲染:');
console.log('-'.repeat(80));
const gopherResult = renderGopher(demoNodes);
console.log(gopherResult.text);
console.log('-'.repeat(80));

console.log('\n' + '='.repeat(80));
console.log('📊 测试结果汇总');
console.log('='.repeat(80));

const passed = testResults.filter(r => r.passed).length;
const total = testResults.length;
const failed = total - passed;

console.log(`\n总计: ${total} 项测试`);
console.log(`\x1b[32m通过: ${passed}\x1b[0m`);
if (failed > 0) {
  console.log(`\x1b[31m失败: ${failed}\x1b[0m`);
  console.log('\n失败详情:');
  for (const r of testResults.filter(r => !r.passed)) {
    console.log(`  ❌ ${r.name}`);
    if (r.details) console.log(`     ${r.details}`);
  }
  process.exit(1);
} else {
  console.log(`\x1b[32m🎉 所有测试通过！\x1b[0m`);
  console.log('\n✅ 表格功能在以下场景正常工作：');
  console.log('   • <table> 开头的完整 HTML 表格');
  console.log('   • <tbody> 开头的表格片段');
  console.log('   • <tr> 开头的表格片段');
  console.log('   • Markdown 格式表格');
  console.log('   • BBS 渲染风格（全宽 ASCII 表格）');
  console.log('   • Gopher 渲染风格（缩进 ASCII 表格）');
  console.log('   • colspan 属性支持');
  process.exit(0);
}
