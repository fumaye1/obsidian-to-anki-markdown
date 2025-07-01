# 测试 %% 过滤功能

这是一个测试文件，用于验证 %% 包裹的内容是否会被正确过滤。

## 基本笔记

START
Basic
Front: 这是一个问题 
Back: 这是答案 

END

## 内联笔记

这是一个内联笔记 STARTI[Basic]Front: 内联问题  Back: 内联答案 ENDI

## 包含 %% 但不应该被过滤的内容

START
Basic
Front: 这个问题包含 %% 符号但不应该被过滤
Back: 这个答案也包含 %% 符号但不应该被过滤

END

## 多行 %% 注释

START
Basic
Front: 这个问题包含多行注释
Back: 

END 