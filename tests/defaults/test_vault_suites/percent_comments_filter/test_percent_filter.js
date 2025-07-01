// 简单的测试脚本来验证 %% 过滤功能
const testText = `这是一个测试文本 %% 这是注释内容 %% 这是正常内容 %% 另一个注释 %% 结束`;

// 模拟过滤函数
function filterPercentComments(text) {
    return text.replace(/%%[\s\S]*?%%/g, '');
}

// 测试过滤功能
const filteredText = filterPercentComments(testText);
console.log('原始文本:', testText);
console.log('过滤后文本:', filteredText);

// 验证结果
const expectedText = '这是一个测试文本  这是正常内容  结束';
if (filteredText.trim() === expectedText.trim()) {
    console.log('✅ 测试通过：%% 过滤功能正常工作');
} else {
    console.log('❌ 测试失败：过滤结果不符合预期');
    console.log('期望:', expectedText);
    console.log('实际:', filteredText);
} 