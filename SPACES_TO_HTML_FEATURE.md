# 空格和空行HTML转换功能实现总结

## 功能概述

为 Obsidian_to_Anki 插件添加了 "Convert Spaces to HTML" 配置选项，允许用户选择是否将空格和空行转换为HTML标签。

## 实现的功能

1. **设置界面**：在插件设置中添加了切换按钮
2. **配置选项**：新增 "Convert Spaces to HTML" 布尔值设置
3. **转换逻辑**：实现了空格和空行到HTML标签的转换功能
4. **向后兼容**：默认禁用，不影响现有用户

## 修改的文件

### 1. 设置接口 (`src/interfaces/settings-interface.ts`)
- 在 `PluginSettings.Defaults` 接口中添加 `"Convert Spaces to HTML": boolean`
- 在 `FileData` 接口中添加 `convert_spaces_to_html: boolean`

### 2. 主插件文件 (`main.ts`)
- 在默认设置中添加 `"Convert Spaces to HTML": false`

### 3. 设置界面 (`src/settings.ts`)
- 在 `defaultDescs` 中添加描述文本
- 在 `setup_defaults()` 方法中添加新选项的初始化检查

### 4. 设置转换 (`src/setting-to-data.ts`)
- 在 `settingToData()` 函数中添加新选项的处理

### 5. 格式转换器 (`src/format.ts`)
- 添加 `convertSpacesToHtml()` 方法
- 修改 `format()` 方法，添加 `convert_spaces_to_html` 参数

### 6. 笔记处理 (`src/note.ts`)
- 在 `AbstractNote` 类中添加 `convert_spaces_to_html` 属性
- 更新构造函数，添加新参数
- 在 `Note`、`InlineNote` 和 `RegexNote` 类中传递参数
- 在 `getFields()` 方法中使用转换功能

### 7. 文件处理 (`src/file.ts`)
- 更新所有 `Note`、`InlineNote` 和 `RegexNote` 构造函数调用
- 传递 `this.data.convert_spaces_to_html` 参数

## 技术实现

### 转换规则
```javascript
text
    .replace(/ /g, '&nbsp;')  // 空格 -> &nbsp;
    .replace(/\n\s*\n/g, '<br><br>')  // 空行 -> <br><br>
    .replace(/\n/g, '<br>')  // 换行 -> <br>
```

### 转换逻辑
1. 在格式转换的最后阶段执行转换
2. 先处理空行，再处理单个换行符，避免重复转换
3. 只转换空格和空行，不影响其他格式

### 设置流程
1. 用户在设置界面切换开关
2. 设置保存到插件数据
3. 同步时读取设置并传递给格式转换器
4. 格式转换器根据设置决定是否转换

## 测试

创建了完整的测试套件：
- 测试文件：`tests/defaults/test_vault_suites/spaces_to_html/`
- 包含各种空格和空行场景的测试用例
- JavaScript 测试脚本验证转换逻辑

## 使用方法

1. 打开 Obsidian 设置
2. 找到 Obsidian_to_Anki 插件设置
3. 在 "Defaults" 部分找到 "Convert Spaces to HTML" 选项
4. 切换开关来控制是否启用空格HTML转换功能
5. 同步笔记到 Anki 时，会根据设置决定是否转换空格和空行

## 示例

### 原始笔记内容
```
START
Basic
Front: 这是一个问题，包含多个空格：    这里有很多空格
Back: 这是答案

这里有一个空行

还有另一个空行

END
```

### 启用HTML转换后
```
START
Basic
Front: 这是一个问题，包含多个空格：&nbsp;&nbsp;&nbsp;&nbsp;这里有很多空格
Back: 这是答案<br><br>这里有一个空行<br><br>还有另一个空行<br><br>

END
```

### 禁用HTML转换后
```
START
Basic
Front: 这是一个问题，包含多个空格：    这里有很多空格
Back: 这是答案

这里有一个空行

还有另一个空行

END
```

## 转换规则详解

### 空格转换
- 所有空格字符转换为 `&nbsp;`
- 包括连续的空格
- 保持原有的空格数量

### 换行符转换
- 单个换行符转换为 `<br>`
- 空行（连续换行）转换为 `<br><br>`
- 先处理空行，再处理单个换行符

### 处理顺序
1. 先处理空行：`\n\s*\n` -> `<br><br>`
2. 再处理单个换行符：`\n` -> `<br>`
3. 最后处理空格：` ` -> `&nbsp;`

## 兼容性

- 默认禁用，不影响现有用户
- 向后兼容，不会破坏现有配置
- 支持所有现有的笔记类型和格式
- 不影响其他格式处理（如粗体、斜体、链接等）

## 注意事项

- 转换在格式处理的最后阶段进行，确保其他格式处理不受影响
- 只转换空格和空行，不会影响其他Markdown格式
- 转换是可选的，用户可以根据需要启用或禁用 