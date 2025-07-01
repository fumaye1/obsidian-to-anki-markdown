import { AnkiConnectNote } from './interfaces/note-interface'
import { basename, extname } from 'path'
// import { Converter } from 'showdown'  // 移除showdown导入
import { CachedMetadata } from 'obsidian'
import * as c from './constants'

// import showdownHighlight from 'showdown-highlight'  // 移除showdown-highlight导入

const ANKI_MATH_REGEXP:RegExp = /(\\\[[\s\S]*?\\\])|(\\\([\s\S]*?\\\))/g
const HIGHLIGHT_REGEXP:RegExp = /==(.*?)==/g

// 移除不再使用的替换常量
// const MATH_REPLACE:string = "OBSTOANKIMATH"
// const INLINE_CODE_REPLACE:string = "OBSTOANKICODEINLINE"
// const DISPLAY_CODE_REPLACE:string = "OBSTOANKICODEDISPLAY"

const CLOZE_REGEXP:RegExp = /(?:(?<!{){(?:c?(\d+)[:|])?(?!{))((?:[^\n][\n]?)+?)(?:(?<!})}(?!}))/g

const IMAGE_EXTS: string[] = [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".svg", ".tiff"]
const AUDIO_EXTS: string[] = [".wav", ".m4a", ".flac", ".mp3", ".wma", ".aac", ".webm"]

let cloze_unset_num: number = 1

export class FormatConverter {

	file_cache: CachedMetadata
	vault_name: string
	detectedMedia: Set<string>

	constructor(file_cache: CachedMetadata, vault_name: string) {
		this.vault_name = vault_name
		this.file_cache = file_cache
		this.detectedMedia = new Set()
	}

	getUrlFromLink(link: string): string {
        return "obsidian://open?vault=" + encodeURIComponent(this.vault_name) + String.raw`&file=` + encodeURIComponent(link)
    }

	format_note_with_url(note: AnkiConnectNote, url: string, field: string): void {
		note.fields[field] += '<br><a href="' + url + '" class="obsidian-link">Obsidian</a>'
	}

	format_note_with_frozen_fields(note: AnkiConnectNote, frozen_fields_dict: Record<string, Record<string, string>>): void {
		for (let field in note.fields) {
			note.fields[field] += frozen_fields_dict[note.modelName][field]
		}
	}

	filterPercentComments(text: string): string {
		/*Filter out content wrapped in %% (percent signs)*/
		return text.replace(/%%[\s\S]*?%%/g, '')
	}

	convertSpacesToHtml(text: string): string {
		/*只转换空行和换行，不再将空格替换为&nbsp;*/
		return text
			.replace(/\n\s*\n/g, '<br><br>')  // 将空行转换为 <br><br>
			.replace(/\n/g, '<br>')  // 将单个换行符转换为 <br>
	}

	convertToFullHtml(text: string): string {
		/*Convert Markdown to full HTML format*/
		return text
			// 处理标题
			.replace(/^### (.*$)/gim, '<h3>$1</h3>')
			.replace(/^## (.*$)/gim, '<h2>$1</h2>')
			.replace(/^# (.*$)/gim, '<h1>$1</h1>')
			// 处理粗体
			.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
			.replace(/__(.*?)__/g, '<strong>$1</strong>')
			// 处理斜体
			.replace(/\*(.*?)\*/g, '<em>$1</em>')
			.replace(/_(.*?)_/g, '<em>$1</em>')
			// 处理删除线
			.replace(/~~(.*?)~~/g, '<del>$1</del>')
			// 处理代码块
			.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
			.replace(/`([^`]+)`/g, '<code>$1</code>')
			// 处理链接
			.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
			// 处理图片
			.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">')
			// 处理列表
			.replace(/^\* (.*$)/gim, '<li>$1</li>')
			.replace(/^- (.*$)/gim, '<li>$1</li>')
			.replace(/^\d+\. (.*$)/gim, '<li>$1</li>')
			// 处理引用
			.replace(/^> (.*$)/gim, '<blockquote>$1</blockquote>')
			// 处理水平线
			.replace(/^---$/gim, '<hr>')
			// 处理段落（将连续的非空行包装在p标签中）
			.replace(/([^<>\n]+)(\n([^<>\n]+))*(\n|$)/g, function(match) {
				if (match.trim() && !match.startsWith('<')) {
					return '<p>' + match.trim() + '</p>'
				}
				return match
			})
			// 处理空格和换行
			.replace(/ /g, '&nbsp;')
			.replace(/\n\s*\n/g, '<br><br>')
			.replace(/\n/g, '<br>')
	}

	obsidian_to_anki_math(note_text: string): string {
		return note_text.replace(
				c.OBS_DISPLAY_MATH_REGEXP, "\\[$1\\]"
		).replace(
			c.OBS_INLINE_MATH_REGEXP,
			"\\($1\\)"
		)
	}

	cloze_repl(_1: string, match_id: string, match_content: string): string {
		if (match_id == undefined) {
			let result = "{{c" + cloze_unset_num.toString() + "::" + match_content + "}}"
			cloze_unset_num += 1
			return result
		}
		let result = "{{c" + match_id + "::" + match_content + "}}"
		return result
	}

	curly_to_cloze(text: string): string {
		/*Change text in curly brackets to Anki-formatted cloze.*/
		text = text.replace(CLOZE_REGEXP, this.cloze_repl)
		cloze_unset_num = 1
		return text
	}

	getAndFormatMedias(note_text: string): string {
		if (!(this.file_cache.hasOwnProperty("embeds"))) {
			return note_text
		}
		for (let embed of this.file_cache.embeds) {
			if (note_text.includes(embed.original)) {
				this.detectedMedia.add(embed.link)
				if (AUDIO_EXTS.includes(extname(embed.link))) {
					note_text = note_text.replace(new RegExp(c.escapeRegex(embed.original), "g"), "[sound:" + basename(embed.link) + "]")
				} else if (IMAGE_EXTS.includes(extname(embed.link))) {
					note_text = note_text.replace(
						new RegExp(c.escapeRegex(embed.original), "g"),
						'![' + embed.displayText + '](' + basename(embed.link) + ')'
					)
				} else {
					console.warn("Unsupported extension: ", extname(embed.link))
				}
			}
		}
		return note_text
	}

	formatLinks(note_text: string): string {
		if (!(this.file_cache.hasOwnProperty("links"))) {
			return note_text
		}
		for (let link of this.file_cache.links) {
			note_text = note_text.replace(
				new RegExp(c.escapeRegex(link.original), "g"), 
				'[' + link.displayText + '](' + this.getUrlFromLink(link.link) + ')'
			)
		}
		return note_text
	}

	/**
	 * 将无序列表的缩进标准化为每一级2个空格
	 * 只支持 - 符号
	 */
	normalizeUnorderedListIndent(text: string): string {
		const lines = text.split('\n');
		let result: string[] = [];
		for (let line of lines) {
			// 只匹配以 - 开头的无序列表
			const match = line.match(/^(\s*)(-)\s+/);
			if (match) {
				// 计算当前缩进级别（每2个空格为一级）
				const spaceCount = match[1].replace(/\t/g, '  ').length;
				const level = Math.floor(spaceCount / 2);
				const newIndent = '  '.repeat(level);
				// 用标准缩进替换原有缩进
				line = line.replace(/^\s*/, newIndent);
			}
			result.push(line);
		}
		return result.join('\n');
	}

	format(note_text: string, cloze: boolean, highlights_to_cloze: boolean, filter_percent_comments: boolean = false, convert_spaces_to_html: boolean = false, html_conversion_mode: string = "markdown"): string {
		// 0. 过滤%%包裹的内容（如果启用）
		if (filter_percent_comments) {
			note_text = this.filterPercentComments(note_text)
		}
		
		// 1. 转换数学公式（Obsidian格式 -> Anki格式）
		note_text = this.obsidian_to_anki_math(note_text)
		
		// 2. 处理cloze删除
		if (cloze) {
			if (highlights_to_cloze) {
				note_text = note_text.replace(HIGHLIGHT_REGEXP, "{$1}")
			}
			note_text = this.curly_to_cloze(note_text)
		}
		
		// 3. 处理媒体文件（图片和音频）
		note_text = this.getAndFormatMedias(note_text)
		
		// 4. 处理内部链接
		note_text = this.formatLinks(note_text)
		
		// 5. 保持高亮格式（Markdown格式）
		note_text = note_text.replace(HIGHLIGHT_REGEXP, "==$1==")
		
		// 6. 根据HTML转换模式处理
		if (html_conversion_mode === "html") {
			// 完整HTML转换模式
			note_text = this.convertToFullHtml(note_text)
		} else if (convert_spaces_to_html) {
			// Markdown模式，先标准化无序列表缩进，再转换空格和空行
			note_text = this.normalizeUnorderedListIndent(note_text);
			note_text = this.convertSpacesToHtml(note_text)
		}
		// 如果都不启用，保持原始格式
		
		// 7. 清理和返回
		return note_text.trim()
	}
}
