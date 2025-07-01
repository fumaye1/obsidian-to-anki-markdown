// 简单的测试脚本来验证空格和空行HTML转换功能
const testText = `这是一个测试文本，包含多个空格：    这里有很多空格

这里有一个空行

还有另一个空行

这是最后一行`;

// 模拟转换函数
function convertSpacesToHtml(text) {
    return text
        .replace(/ /g, '&nbsp;')  // 将空格转换为 &nbsp;
        .replace(/\n\s*\n/g, '<br><br>')  // 将空行转换为 <br><br>
        .replace(/\n/g, '<br>')  // 将单个换行符转换为 <br>
}

// 测试转换功能
const convertedText = convertSpacesToHtml(testText);
console.log('原始文本:');
console.log(testText);
console.log('\n转换后文本:');
console.log(convertedText);

// 验证结果
const expectedText = `这是一个测试文本，包含多个空格：&nbsp;&nbsp;&nbsp;&nbsp;这里有很多空格<br><br>这里有一个空行<br><br>还有另一个空行<br><br>这是最后一行`;

if (convertedText === expectedText) {
    console.log('\n✅ 测试通过：空格和空行HTML转换功能正常工作');
} else {
    console.log('\n❌ 测试失败：转换结果不符合预期');
    console.log('期望:', expectedText);
    console.log('实际:', convertedText);
}

// 测试特殊情况
console.log('\n=== 特殊情况测试 ===');

// 测试连续空格
const spaceTest = "多个  空格";
const spaceResult = convertSpacesToHtml(spaceTest);
console.log('连续空格测试:', spaceTest, '->', spaceResult);

// 测试混合换行
const mixedTest = "第一行\n\n第二行\n第三行";
const mixedResult = convertSpacesToHtml(mixedTest);
console.log('混合换行测试:', mixedTest, '->', mixedResult); 