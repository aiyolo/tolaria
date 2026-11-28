package main

import (
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// SearchResult mirrors the Rust `search::SearchResult` (snake_case note_type).
type SearchResult struct {
	Title    string  `json:"title"`
	Path     string  `json:"path"`
	Snippet  string  `json:"snippet"`
	Score    float64 `json:"score"`
	NoteType *string `json:"note_type"`
}

// SearchResponse mirrors the Rust `search::SearchResponse` (elapsed_ms snake).
type SearchResponse struct {
	Results   []SearchResult `json:"results"`
	ElapsedMs int64          `json:"elapsed_ms"`
	Query     string         `json:"query"`
	Mode      string         `json:"mode"`
}

type parsedQuery struct {
	include []string
	exclude []string
}

// parseSearchQuery tokenises a query with quoted phrases and -exclusions,
// lowercasing every term (matching the Rust parser's case-insensitive matching).
func parseSearchQuery(query string) parsedQuery {
	var pq parsedQuery
	var b strings.Builder
	quoted := false
	flush := func() {
		if b.Len() == 0 {
			return
		}
		token := b.String()
		b.Reset()
		if strings.HasPrefix(token, "-") && len(token) > 1 {
			pq.exclude = append(pq.exclude, strings.ToLower(token[1:]))
			return
		}
		pq.include = append(pq.include, strings.ToLower(token))
	}
	for _, r := range query {
		switch {
		case r == '"':
			quoted = !quoted
		case !quoted && (r == ' ' || r == '\t' || r == '\n' || r == '\r'):
			flush()
		default:
			b.WriteRune(r)
		}
	}
	flush()
	return pq
}

func deriveMarkdownTitle(content, filename string) string {
	doc := splitFrontmatter(content)
	if h1, ok := extractH1(doc.Body); ok {
		return h1
	}
	if t := newFMView(doc.Fields).str("title"); t != nil && *t != "" {
		return *t
	}
	stem := strings.TrimSuffix(filename, filepath.Ext(filename))
	return slugToTitle(stem)
}

// searchSnippet extracts a short fragment around the first occurrence of term.
func searchSnippet(content, term string) string {
	if term == "" {
		return ""
	}
	lower := strings.ToLower(content)
	idx := strings.Index(lower, term)
	if idx < 0 {
		return ""
	}
	start := strings.LastIndex(lower[:idx], "\n")
	if start < 0 {
		start = idx - 60
		if start < 0 {
			start = 0
		}
	} else {
		start++
	}
	if start > idx {
		start = idx
	}
	end := strings.Index(lower[idx:], "\n")
	if end < 0 {
		end = idx + 120
		if end > len(content) {
			end = len(content)
		}
	} else {
		end += idx
	}
	if end < idx {
		end = idx
	}
	snippet := content[start:end]
	if len(snippet) > 200 {
		cut := 200
		for cut > 0 && (snippet[cut]&0xC0) == 0x80 {
			cut--
		}
		snippet = snippet[:cut] + "…"
	}
	return snippet
}

func isMarkdownSearchCandidate(path string, d fs.DirEntry) bool {
	if d.IsDir() {
		return false
	}
	if filepath.Ext(d.Name()) != ".md" {
		return false
	}
	return true
}

// SearchVault performs a keyword search over markdown files in a vault.
func (v Vaults) SearchVault(vaultPath string, query string, limit int, excludeFrontmatter bool) (SearchResponse, error) {
	start := time.Now()
	root := expandTilde(strings.TrimSpace(vaultPath))
	if limit <= 0 {
		limit = 20
	}
	pq := parseSearchQuery(query)
	response := SearchResponse{Results: []SearchResult{}, Query: query, Mode: "keyword"}
	if len(pq.include) == 0 {
		response.ElapsedMs = time.Since(start).Milliseconds()
		return response, nil
	}

	var results []SearchResult
	walkErr := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if path != root && strings.HasPrefix(d.Name(), ".") {
				return fs.SkipDir
			}
			return nil
		}
		if !isMarkdownSearchCandidate(path, d) {
			return nil
		}
		// Skip any path component starting with ".".
		rel, relErr := filepath.Rel(root, path)
		if relErr == nil {
			for _, part := range strings.Split(filepath.ToSlash(rel), "/") {
				if strings.HasPrefix(part, ".") {
					return nil
				}
			}
		}
		data, readErr := os.ReadFile(path)
		if readErr != nil {
			return nil
		}
		content := string(data)
		searchable := content
		if excludeFrontmatter {
			searchable = strings.TrimLeft(splitFrontmatter(content).Body, " \t\r\n")
		}
		title := deriveMarkdownTitle(content, d.Name())
		result, ok := scoreCandidate(path, title, searchable, pq)
		if ok {
			results = append(results, result)
		}
		return nil
	})
	if walkErr != nil {
		return response, walkErr
	}

	sort.SliceStable(results, func(i, j int) bool { return results[i].Score > results[j].Score })
	if len(results) > limit {
		results = results[:limit]
	}
	if results == nil {
		results = []SearchResult{}
	}
	response.Results = results
	response.ElapsedMs = time.Since(start).Milliseconds()
	return response, nil
}

func scoreCandidate(path, title, searchable string, pq parsedQuery) (SearchResult, bool) {
	contentLower := strings.ToLower(searchable)
	titleLower := strings.ToLower(title)

	for _, term := range pq.exclude {
		if strings.Contains(titleLower, term) || strings.Contains(contentLower, term) {
			return SearchResult{}, false
		}
	}

	score := 0.0
	firstContentTerm := ""
	titleWords := strings.Fields(titleLower)
	for _, term := range pq.include {
		titleMatch := strings.Contains(titleLower, term)
		count := strings.Count(contentLower, term)
		if !titleMatch && count == 0 {
			return SearchResult{}, false
		}
		for _, w := range titleWords {
			if w == term {
				score += 10.0
				break
			}
		}
		if titleMatch && !containsWord(titleWords, term) {
			score += 5.0
		}
		hits := count
		if hits > 20 {
			hits = 20
		}
		score += float64(hits) * 0.5
		if count > 0 && firstContentTerm == "" {
			firstContentTerm = term
		}
	}

	snippet := ""
	if firstContentTerm != "" {
		snippet = searchSnippet(searchable, firstContentTerm)
	}
	return SearchResult{Title: title, Path: path, Snippet: snippet, Score: score, NoteType: nil}, true
}

func containsWord(words []string, term string) bool {
	for _, w := range words {
		if w == term {
			return true
		}
	}
	return false
}
