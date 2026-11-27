package main

import (
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

// VaultEntry is the note descriptor returned by list_vault / read_vault_snapshot.
// JSON field names match the Rust `vault::entry::VaultEntry` (individual serde
// renames; base fields stay snake/camel as declared). All collection fields are
// non-nil so the frontend never sees undefined where it expects an array.
type VaultEntry struct {
	Path                  string              `json:"path"`
	Filename              string              `json:"filename"`
	Title                 string              `json:"title"`
	IsA                   *string             `json:"isA"`
	Aliases               []string            `json:"aliases"`
	BelongsTo             []string            `json:"belongsTo"`
	RelatedTo             []string            `json:"relatedTo"`
	Status                *string             `json:"status"`
	Archived              bool                `json:"archived"`
	ModifiedAt            *int64              `json:"modifiedAt"`
	CreatedAt             *int64              `json:"createdAt"`
	FileSize              int64               `json:"fileSize"`
	Snippet               string              `json:"snippet"`
	Relationships         map[string][]string `json:"relationships"`
	Icon                  *string             `json:"icon"`
	Color                 *string             `json:"color"`
	Order                 *int64              `json:"order"`
	SidebarLabel          *string             `json:"sidebarLabel"`
	Template              *string             `json:"template"`
	Sort                  *string             `json:"sort"`
	View                  *string             `json:"view"`
	NoteWidth             *string             `json:"noteWidth"`
	Display               *string             `json:"display"`
	Visible               *bool               `json:"visible"`
	Organized             bool                `json:"organized"`
	Favorite              bool                `json:"favorite"`
	FavoriteIndex         *int64              `json:"favoriteIndex"`
	WordCount             int                 `json:"wordCount"`
	OutgoingLinks         []string            `json:"outgoingLinks"`
	Properties            map[string]any      `json:"properties"`
	ListPropertiesDisplay []string            `json:"listPropertiesDisplay"`
	HasH1                 bool                `json:"hasH1"`
	FileKind              string              `json:"fileKind"`
}

// newVaultEntry returns an entry with all slice/map fields initialised.
func newVaultEntry() VaultEntry {
	return VaultEntry{
		Aliases:               []string{},
		BelongsTo:             []string{},
		RelatedTo:             []string{},
		Relationships:         map[string][]string{},
		OutgoingLinks:         []string{},
		Properties:            map[string]any{},
		ListPropertiesDisplay: []string{},
		FileKind:              "markdown",
	}
}

var reservedFrontmatterKeys = map[string]bool{
	"type": true, "is_a": true, "status": true, "aliases": true,
	"title": true, "template": true,
	"view": true, "visible": true, "_archived": true, "archived": true,
	"_icon": true, "icon": true, "color": true, "_color": true,
	"_order": true, "order": true, "_sidebar_label": true, "sidebar_label": true,
	"_sort": true, "sort": true, "_width": true, "width": true, "_display": true,
	"_pinned_properties": true, "_organized": true, "_favorite": true,
	"_favorite_index": true, "_list_properties_display": true, "name": true,
}

func normalizeKey(key string) string {
	return strings.ReplaceAll(strings.ToLower(strings.TrimSpace(key)), " ", "_")
}

// fmView offers alias-aware lookups over the parsed frontmatter fields.
type fmView struct {
	byNormalized map[string]any
	originals    map[string]string
}

func newFMView(fields map[string]any) fmView {
	view := fmView{byNormalized: map[string]any{}, originals: map[string]string{}}
	for k, v := range fields {
		nk := normalizeKey(k)
		if _, exists := view.byNormalized[nk]; !exists {
			view.byNormalized[nk] = v
			view.originals[nk] = k
		}
	}
	return view
}

func (v fmView) lookup(aliases ...string) (any, bool) {
	for _, alias := range aliases {
		if val, ok := v.byNormalized[normalizeKey(alias)]; ok {
			return val, true
		}
	}
	return nil, false
}

func toStringSlice(val any) []string {
	switch t := val.(type) {
	case []string:
		out := make([]string, 0, len(t))
		for _, item := range t {
			if s := strings.TrimSpace(item); s != "" {
				out = append(out, s)
			}
		}
		return out
	case string:
		if s := strings.TrimSpace(t); s != "" {
			return []string{s}
		}
	}
	return nil
}

func (v fmView) str(aliases ...string) *string {
	val, ok := v.lookup(aliases...)
	if !ok {
		return nil
	}
	items := toStringSlice(val)
	if len(items) == 0 {
		if s, isStr := val.(string); isStr {
			if t := strings.TrimSpace(s); t != "" {
				return &t
			}
		}
		return nil
	}
	first := items[0]
	return &first
}

func (v fmView) strList(aliases ...string) []string {
	val, ok := v.lookup(aliases...)
	if !ok {
		return nil
	}
	return toStringSlice(val)
}

func (v fmView) intVal(aliases ...string) *int64 {
	val, ok := v.lookup(aliases...)
	if !ok {
		return nil
	}
	switch t := val.(type) {
	case int:
		n := int64(t)
		return &n
	case int64:
		return &t
	}
	return nil
}

// boolVal implements the bool-or-string coercion used by the Rust parser.
func (v fmView) boolVal(aliases ...string) *bool {
	val, ok := v.lookup(aliases...)
	if !ok {
		return nil
	}
	var b bool
	switch t := val.(type) {
	case bool:
		b = t
	case string:
		switch strings.ToLower(strings.TrimSpace(t)) {
		case "true", "yes", "1":
			b = true
		default:
			b = false
		}
	case int:
		b = t != 0
	case int64:
		b = t != 0
	default:
		return nil
	}
	return &b
}

var wikilinkRe = regexp.MustCompile(`\[\[([^\]]*)\]\]`)

func extractLinksInString(s string) []string {
	var links []string
	for _, m := range wikilinkRe.FindAllStringSubmatch(s, -1) {
		links = append(links, "[["+m[1]+"]]")
	}
	return links
}

// extractRelationships collects non-reserved frontmatter keys whose value holds
// wikilinks, retaining the original key spelling and the `[[ ]]` brackets.
func extractRelationships(doc frontmatterDoc) map[string][]string {
	rels := map[string][]string{}
	for key, val := range doc.Fields {
		if reservedFrontmatterKeys[normalizeKey(key)] {
			continue
		}
		var found []string
		switch t := val.(type) {
		case string:
			found = extractLinksInString(t)
		case []string:
			for _, item := range t {
				found = append(found, extractLinksInString(item)...)
			}
		}
		if len(found) > 0 {
			rels[key] = found
		}
	}
	return rels
}

// extractProperties keeps scalar frontmatter values (skipping reserved keys and
// any array containing a wikilink), matching the Rust property surface.
func extractProperties(doc frontmatterDoc) map[string]any {
	props := map[string]any{}
	for key, val := range doc.Fields {
		if reservedFrontmatterKeys[normalizeKey(key)] {
			continue
		}
		switch t := val.(type) {
		case string:
			if strings.Contains(t, "[[") {
				continue
			}
			props[key] = t
		case bool, int, int64:
			props[key] = t
		case []string:
			if len(t) == 1 {
				props[key] = t[0]
				continue
			}
			props[key] = t
		}
	}
	return props
}

func slugToTitle(stem string) string {
	parts := strings.Split(stem, "-")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p == "" {
			continue
		}
		out = append(out, strings.ToUpper(p[:1])+p[1:])
	}
	return strings.Join(out, " ")
}

var markdownInlineStrip = []*regexp.Regexp{
	regexp.MustCompile(`~~(\S[^~]*\S|\S)~~`),
	regexp.MustCompile(`\[([^\]]+)\]\([^)]+\)`),
	regexp.MustCompile(`\[\[[^|\]]+\|([^\]]+)\]\]`),
	regexp.MustCompile(`\[\[([^\]]+)\]\]`),
}

func stripMarkdownChars(s string) string {
	for i, re := range markdownInlineStrip {
		if i >= 2 && i <= 3 {
			s = re.ReplaceAllString(s, "$1")
			continue
		}
		s = re.ReplaceAllString(s, "$1")
	}
	s = strings.ReplaceAll(s, "*", "")
	s = strings.ReplaceAll(s, "`", "")
	return s
}

func firstNonEmptyLine(body string) (string, bool) {
	for _, line := range strings.Split(body, "\n") {
		if t := strings.TrimSpace(line); t != "" {
			return t, true
		}
	}
	return "", false
}

func extractH1(body string) (string, bool) {
	line, ok := firstNonEmptyLine(body)
	if !ok || !strings.HasPrefix(line, "# ") {
		return "", false
	}
	return strings.TrimSpace(stripMarkdownChars(strings.TrimPrefix(line, "# "))), true
}

func bodyWithoutFirstH1(body string) string {
	lines := strings.Split(body, "\n")
	for i, line := range lines {
		t := strings.TrimSpace(line)
		if t == "" {
			continue
		}
		if strings.HasPrefix(t, "# ") {
			return strings.Join(lines[i+1:], "\n")
		}
		break
	}
	return body
}

func truncateWithEllipsis(s string, max int) string {
	if len(s) <= max {
		return s
	}
	cut := max
	for cut > 0 && (s[cut]&0xC0) == 0x80 {
		cut--
	}
	return s[:cut] + "..."
}

var listMarkerRe = regexp.MustCompile(`^(\* |- |\+ |[0-9]{1,3}\. )`)

func extractSnippet(body string) string {
	body = strings.TrimSpace(bodyWithoutFirstH1(body))
	var kept []string
	for _, line := range strings.Split(body, "\n") {
		t := strings.TrimSpace(line)
		if t == "" || strings.HasPrefix(t, "#") || strings.HasPrefix(t, "```") || strings.HasPrefix(t, "---") {
			continue
		}
		t = listMarkerRe.ReplaceAllString(t, "")
		kept = append(kept, t)
	}
	snippet := strings.TrimSpace(stripMarkdownChars(strings.Join(kept, " ")))
	if snippet == "" {
		return ""
	}
	return truncateWithEllipsis(snippet, 160)
}

var (
	cjkRe       = regexp.MustCompile(`[\p{Han}\p{Hiragana}\p{Katakana}]`)
	wordRe      = regexp.MustCompile(`[\p{L}\p{N}]['’\p{L}\p{N}]*`)
	wikiStripRe = regexp.MustCompile(`\[\[[^\]]*\]\]`)
	mdMarkRe    = regexp.MustCompile("[#*_`>~|\\[\\]\\-]")
)

func countBodyWords(body string) int {
	body = bodyWithoutFirstH1(body)
	body = wikiStripRe.ReplaceAllString(body, "")
	body = mdMarkRe.ReplaceAllString(body, "")
	cjk := len(cjkRe.FindAllString(body, -1))
	body = cjkRe.ReplaceAllString(body, " ")
	words := len(wordRe.FindAllString(body, -1))
	return cjk + words
}

func extractOutgoingLinkTargets(body string) []string {
	seen := map[string]bool{}
	var out []string
	for _, m := range wikilinkRe.FindAllStringSubmatch(body, -1) {
		target := m[1]
		if idx := strings.Index(target, "|"); idx >= 0 {
			target = target[:idx]
		}
		target = strings.TrimSpace(target)
		if target == "" || seen[target] {
			continue
		}
		seen[target] = true
		out = append(out, target)
	}
	sort.Strings(out)
	return out
}

func secondsPtr(t time.Time) *int64 {
	if t.IsZero() {
		return nil
	}
	s := t.Unix()
	return &s
}

// parseMarkdownEntry builds a VaultEntry from a markdown file's content and
// filesystem metadata.
func parseMarkdownEntry(path string, content string, info os.FileInfo) VaultEntry {
	entry := newVaultEntry()
	entry.Path = path
	entry.Filename = filepath.Base(path)
	entry.FileSize = info.Size()
	entry.ModifiedAt = secondsPtr(info.ModTime())
	entry.CreatedAt = secondsPtr(info.ModTime())

	doc := splitFrontmatter(content)
	fm := newFMView(doc.Fields)

	stem := strings.TrimSuffix(entry.Filename, filepath.Ext(entry.Filename))
	bodyH1, hasH1 := extractH1(doc.Body)
	entry.HasH1 = hasH1
	if hasH1 {
		entry.Title = bodyH1
	} else if t := fm.str("title"); t != nil && *t != "" {
		entry.Title = *t
	} else {
		entry.Title = slugToTitle(stem)
	}

	entry.IsA = fm.str("type", "is_a", "Is A")
	entry.Aliases = fm.strList("aliases")
	entry.Status = fm.str("Status", "status")
	if b := fm.boolVal("_archived", "Archived", "archived"); b != nil {
		entry.Archived = *b
	}
	entry.Icon = fm.str("_icon", "icon")
	entry.Color = fm.str("color", "_color")
	entry.Order = fm.intVal("_order", "order")
	entry.SidebarLabel = fm.str("_sidebar_label", "sidebar_label", "sidebar label")
	entry.Sort = fm.str("_sort", "sort")
	entry.View = fm.str("view")
	entry.Template = fm.str("template")
	if w := fm.str("_width", "width"); w != nil {
		lw := strings.ToLower(*w)
		if lw == "normal" || lw == "wide" {
			entry.NoteWidth = &lw
		}
	}
	if d := fm.str("_display"); d != nil {
		ld := strings.ToLower(*d)
		if ld == "text" || ld == "sheet" {
			entry.Display = &ld
		}
	}
	entry.Visible = fm.boolVal("visible")
	if b := fm.boolVal("_organized"); b != nil {
		entry.Organized = *b
	}
	if b := fm.boolVal("_favorite"); b != nil {
		entry.Favorite = *b
	}
	entry.FavoriteIndex = fm.intVal("_favorite_index")
	entry.ListPropertiesDisplay = fm.strList("_list_properties_display")

	entry.Relationships = extractRelationships(doc)
	if entry.IsA != nil && *entry.IsA != "" && *entry.IsA != "Type" {
		entry.Relationships["Type"] = []string{"[[" + strings.ToLower(*entry.IsA) + "]]"}
	}
	entry.BelongsTo = firstNonEmptyList(entry.Relationships["belongs_to"], entry.Relationships["Belongs to"])
	entry.RelatedTo = firstNonEmptyList(entry.Relationships["related_to"], entry.Relationships["Related to"])

	entry.Properties = extractProperties(doc)
	if entry.IsA != nil && *entry.IsA == "Type" {
		if raw, ok := doc.Fields["status"]; ok {
			entry.Properties["status"] = raw
		} else if raw, ok := doc.Fields["Status"]; ok {
			entry.Properties["Status"] = raw
		}
	}

	entry.Snippet = extractSnippet(doc.Body)
	entry.WordCount = countBodyWords(doc.Body)
	entry.OutgoingLinks = extractOutgoingLinkTargets(doc.Body)
	return entry
}

func firstNonEmptyList(lists ...[]string) []string {
	for _, l := range lists {
		if len(l) > 0 {
			return l
		}
	}
	return []string{}
}
