# %% 过滤功能实现总结

## 功能概述

为 Obsidian_to_Anki 插件添加了 "Filter Percent Comments" 配置选项，允许用户选择是否过滤掉 `%%` 包裹的内容。

## 实现的功能

1. **设置界面**：在插件设置中添加了切换按钮
2. **配置选项**：新增 "Filter Percent Comments" 布尔值设置
3. **过滤逻辑**：实现了 `%%` 包裹内容的过滤功能
4. **向后兼容**：默认禁用，不影响现有用户

## 修改的文件

### 1. 设置接口 (`src/interfaces/settings-interface.ts`)
- 在 `PluginSettings.Defaults` 接口中添加 `"Filter Percent Comments": boolean`
- 在 `FileData` 接口中添加 `filter_percent_comments: boolean`

### 2. 主插件文件 (`main.ts`)
- 在默认设置中添加 `"Filter Percent Comments": false`

### 3. 设置界面 (`src/settings.ts`)
- 在 `defaultDescs` 中添加描述文本
- 在 `setup_defaults()` 方法中添加新选项的初始化检查

### 4. 设置转换 (`src/setting-to-data.ts`)
- 在 `settingToData()` 函数中添加新选项的处理

### 5. 格式转换器 (`src/format.ts`)
- 添加 `filterPercentComments()` 方法
- 修改 `format()` 方法，添加 `filter_percent_comments` 参数

### 6. 笔记处理 (`src/note.ts`)
- 在 `AbstractNote` 类中添加 `filter_percent_comments` 属性
- 更新构造函数，添加新参数
- 在 `Note`、`InlineNote` 和 `RegexNote` 类中传递参数
- 在 `getFields()` 方法中使用过滤功能

### 7. 文件处理 (`src/file.ts`)
- 更新所有 `Note`、`InlineNote` 和 `RegexNote` 构造函数调用
- 传递 `this.data.filter_percent_comments` 参数

## 技术实现

### 正则表达式
```javascript
/%%[\s\S]*?%%/g
```

### 过滤逻辑
1. 在格式转换的第一步执行过滤
2. 使用非贪婪匹配，确保正确处理多个 %% 块
3. 支持多行内容过滤

### 设置流程
1. 用户在设置界面切换开关
2. 设置保存到插件数据
3. 同步时读取设置并传递给格式转换器
4. 格式转换器根据设置决定是否过滤

## 测试

创建了完整的测试套件：
- 测试文件：`tests/defaults/test_vault_suites/percent_comments_filter/`
- 包含各种 %% 注释场景的测试用例
- JavaScript 测试脚本验证过滤逻辑

## 使用方法

1. 打开 Obsidian 设置
2. 找到 Obsidian_to_Anki 插件设置
3. 在 "Defaults" 部分找到 "Filter Percent Comments" 选项
4. 切换开关来控制是否启用 %% 过滤功能
5. 同步笔记到 Anki 时，会根据设置决定是否过滤 %% 包裹的内容

## 示例

### 原始笔记内容
```
START
Basic
Front: 问题 %% 这是注释，不会显示在Anki中 %%
Back: 答案 %% 这也是注释 %%
END
```

### 启用过滤后
```
START
Basic
Front: 问题 
Back: 答案 
END
```

### 禁用过滤后
```
START
Basic
Front: 问题 %% 这是注释，不会显示在Anki中 %%
Back: 答案 %% 这也是注释 %%
END
```

## 兼容性

- 默认禁用，不影响现有用户
- 向后兼容，不会破坏现有配置
- 支持所有现有的笔记类型和格式 