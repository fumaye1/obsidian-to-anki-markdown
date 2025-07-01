# Obsidian_to_Anki 插件 - 重构版本

## 功能概述

这是一个增强版的 Obsidian_to_Anki 插件，提供了完整的 HTML 转换功能和空格处理选项。

## 新增功能

### 1. HTML 转换模式
- **Markdown 模式**：保留原始 Markdown 格式，可选择转换空格和空行
- **HTML 模式**：完全转换为 HTML 格式，提供更好的 Anki 兼容性

### 2. 空格和空行处理
- 空格转换为 `&nbsp;`
- 空行转换为 `<br>` 标签
- 保持原有格式结构

### 3. 设置选项
- **HTML Conversion Mode**：选择转换模式（markdown/html）
- **Convert Spaces to HTML**：在 Markdown 模式下控制空格转换

## 使用方法

### 1. 安装插件
将 `obsidian-to-anki-markdown` 文件夹复制到 Obsidian 的插件目录中。

### 2. 配置设置
1. 打开 Obsidian 设置
2. 找到 "Obsidian_to_Anki" 插件
3. 在 "Defaults" 部分配置：
   - **HTML Conversion Mode**：选择 "markdown" 或 "html"
   - **Convert Spaces to HTML**：在 markdown 模式下控制空格转换

### 3. 创建笔记
使用标准的 Obsidian_to_Anki 语法创建笔记：

```
START
Basic
Front: 问题内容
Back: 答案内容
END
```

### 4. 同步到 Anki
点击插件按钮或使用命令面板同步笔记到 Anki。

## 转换示例

### Markdown 模式（默认）
```
START
Basic
Front: 这是**粗体**文本
Back: 这是*斜体*文本

包含空行
END
```

转换后：
```
Front: 这是**粗体**文本
Back: 这是*斜体*文本<br><br>包含空行
```

### HTML 模式
```
START
Basic
Front: 这是**粗体**文本
Back: 这是*斜体*文本

包含空行
END
```

转换后：
```
Front: 这是<strong>粗体</strong>文本
Back: <p>这是<em>斜体</em>文本</p><br><br><p>包含空行</p>
```

## 技术特性

- **向后兼容**：完全兼容原有的 Obsidian_to_Anki 功能
- **渐进增强**：新功能作为可选特性提供
- **性能优化**：高效的转换算法
- **错误处理**：完善的错误处理机制

## 文件结构

```
obsidian-to-anki-markdown/
├── main.js          # 主插件文件
├── styles.css       # 样式文件
├── manifest.json    # 插件清单
└── README.md        # 说明文档
```

## 版本信息

- **版本**：3.6.0
- **最低 Obsidian 版本**：0.9.20
- **作者**：基于 Pseudonium 的原始插件增强

## 注意事项

1. 首次使用建议备份现有的 Anki 数据
2. 在 markdown 模式下，空格转换是可选的
3. 在 html 模式下，所有内容都会转换为 HTML 格式
4. 建议先在测试环境中验证功能

## 支持

如有问题或建议，请参考原始插件的 GitHub 仓库或提交 issue。 