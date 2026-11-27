package main

import (
	"strings"
)

// frontmatterDoc is the result of splitting a markdown file into its YAML
// frontmatter and body. Fields keeps the raw top-level keys (in order) for the
// extractors to read; Body excludes the frontmatter block.
type frontmatterDoc struct {
	Fields map[string]any
	Order  []string
	Body   string
}

// splitFrontmatter separates a leading `---` YAML block from the body. It
// accepts an optional UTF-8 BOM and CRLF line endings. When the block has no
// closing `---`, the whole file is treated as body (no frontmatter), matching
// the Tauri parser's graceful fallback.
func splitFrontmatter(content string) frontmatterDoc {
	doc := frontmatterDoc{Fields: map[string]any{}}
	text := strings.TrimPrefix(content, "\ufeff")
	normalized := strings.ReplaceAll(text, "\r\n", "\n")
	lines := strings.Split(normalized, "\n")
	if len(lines) == 0 || strings.TrimRight(lines[0], " \t") != "---" {
		doc.Body = normalized
		return doc
	}
	closeIdx := -1
	for i := 1; i < len(lines); i++ {
		if strings.TrimRight(lines[i], " \t") == "---" {
			closeIdx = i
			break
		}
	}
	if closeIdx == -1 {
		doc.Body = normalized
		return doc
	}
	parseFrontmatterLines(lines[1:closeIdx], &doc)
	doc.Body = strings.Join(lines[closeIdx+1:], "\n")
	return doc
}

// parseFrontmatterLines parses the indentation-light YAML subset Tolaria uses:
// `key: scalar`, inline arrays `[a, b]`, and block lists `key:` followed by
// `  - item` lines. Nested maps deeper than one level are flattened to a list
// of "k: v" strings, which is what the Rust line-based fallback does.
func parseFrontmatterLines(lines []string, doc *frontmatterDoc) {
	var currentListKey string
	var currentList []string
	flush := func() {
		if currentListKey != "" {
			doc.Fields[currentListKey] = currentList
			currentListKey = ""
			currentList = nil
		}
	}
	for _, raw := range lines {
		line := strings.TrimRight(raw, " \t")
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		indented := line[0] == ' ' || line[0] == '\t'
		if indented && strings.HasPrefix(trimmed, "- ") && currentListKey != "" {
			currentList = append(currentList, scalarToString(trimmed[2:]))
			continue
		}
		colon := strings.Index(trimmed, ":")
		if colon < 0 {
			continue
		}
		key := strings.TrimSpace(trimmed[:colon])
		valueText := strings.TrimSpace(trimmed[colon+1:])
		if indented && currentListKey != "" {
			// Continuation of a nested structure; keep as a flattened string.
			currentList = append(currentList, key+": "+scalarToString(valueText))
			continue
		}
		flush()
		if key == "" {
			continue
		}
		if valueText == "" {
			// Possible block list; start collecting.
			currentListKey = key
			currentList = []string{}
			continue
		}
		doc.Fields[key] = parseScalarValue(valueText)
		doc.Order = appendUniqueString(doc.Order, key)
	}
	flush()
}

func appendUniqueString(list []string, v string) []string {
	for _, x := range list {
		if x == v {
			return list
		}
	}
	return append(list, v)
}

// parseScalarValue converts a raw YAML scalar to a Go value: inline array,
// quoted string, bool, integer or plain string.
func parseScalarValue(raw string) any {
	raw = strings.TrimSpace(raw)
	if strings.HasPrefix(raw, "[") && strings.HasSuffix(raw, "]") {
		inner := strings.TrimSpace(raw[1 : len(raw)-1])
		if inner == "" {
			return []string{}
		}
		parts := splitInlineList(inner)
		out := make([]string, 0, len(parts))
		for _, p := range parts {
			out = append(out, scalarToString(p))
		}
		return out
	}
	// Strip a trailing inline comment introduced by " #".
	if idx := strings.Index(raw, " #"); idx >= 0 {
		raw = strings.TrimSpace(raw[:idx])
	}
	switch strings.ToLower(raw) {
	case "true", "yes":
		return true
	case "false", "no":
		return false
	}
	if n, ok := parseStrictInt(raw); ok {
		return n
	}
	return scalarToString(raw)
}

// splitInlineList splits `a, b, "c, d"` respecting quotes.
func splitInlineList(s string) []string {
	var parts []string
	var b strings.Builder
	inQuote := false
	var quote byte
	for i := 0; i < len(s); i++ {
		c := s[i]
		if inQuote {
			b.WriteByte(c)
			if c == quote {
				inQuote = false
			}
			continue
		}
		switch c {
		case '\'', '"':
			inQuote = true
			quote = c
			b.WriteByte(c)
		case ',':
			parts = append(parts, b.String())
			b.Reset()
		default:
			b.WriteByte(c)
		}
	}
	if b.Len() > 0 || len(parts) > 0 {
		parts = append(parts, b.String())
	}
	for i := range parts {
		parts[i] = strings.TrimSpace(parts[i])
	}
	return parts
}

func scalarToString(raw string) string {
	raw = strings.TrimSpace(raw)
	if len(raw) >= 2 {
		first, last := raw[0], raw[len(raw)-1]
		if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
			return raw[1 : len(raw)-1]
		}
	}
	return raw
}

func parseStrictInt(raw string) (int, bool) {
	if raw == "" {
		return 0, false
	}
	i := 0
	if raw[0] == '-' || raw[0] == '+' {
		i = 1
	}
	if i >= len(raw) {
		return 0, false
	}
	for ; i < len(raw); i++ {
		if raw[i] < '0' || raw[i] > '9' {
			return 0, false
		}
	}
	n := 0
	neg := raw[0] == '-'
	start := 0
	if neg || raw[0] == '+' {
		start = 1
	}
	for j := start; j < len(raw); j++ {
		n = n*10 + int(raw[j]-'0')
	}
	if neg {
		n = -n
	}
	return n, true
}
