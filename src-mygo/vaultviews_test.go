package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestListViewsParsesRealDemoVault(t *testing.T) {
	vault := filepath.Join("..", "demo-vault-v2")
	if info, err := os.Stat(vault); err != nil || !info.IsDir() {
		t.Skip("demo-vault-v2 not present")
	}
	svc := Vaults{ConfigDir: t.TempDir()}
	views, err := svc.ListViews(vault)
	if err != nil {
		t.Fatal(err)
	}
	if len(views) != 1 {
		t.Fatalf("expected 1 view, got %d: %+v", len(views), views)
	}
	v := views[0]
	if v.Filename != "active-projects.yml" {
		t.Fatalf("filename = %q", v.Filename)
	}
	name, _ := v.Definition["name"].(string)
	if name != "Active Projects" {
		t.Fatalf("name = %q", name)
	}
	icon, _ := v.Definition["icon"].(string)
	if icon != "rocket" {
		t.Fatalf("icon = %q", icon)
	}
	sortKey, _ := v.Definition["sort"].(string)
	if sortKey != "modified:desc" {
		t.Fatalf("sort = %q", sortKey)
	}
	filters, ok := v.Definition["filters"].(map[string]any)
	if !ok {
		t.Fatalf("filters = %#v", v.Definition["filters"])
	}
	all, ok := filters["all"].([]any)
	if !ok || len(all) != 1 {
		t.Fatalf("filters.all = %#v", filters["all"])
	}
	cond, _ := all[0].(map[string]any)
	if cond["field"] != "type" || cond["op"] != "equals" || cond["value"] != "Project" {
		t.Fatalf("condition = %#v", cond)
	}
	// JSON encodes cleanly for the frontend contract.
	if _, err := json.Marshal(views); err != nil {
		t.Fatal(err)
	}
}

func TestListViewsDefaultsAndOrdering(t *testing.T) {
	root := t.TempDir()
	viewsDir := filepath.Join(root, "views")
	os.MkdirAll(viewsDir, 0o755)
	os.WriteFile(filepath.Join(viewsDir, "z-no-order.yml"), []byte("name: Z\nfilters:\n  all: []\n"), 0o644)
	os.WriteFile(filepath.Join(viewsDir, "a-ordered.yml"), []byte("name: A\norder: 2\nfilters:\n  any: []\n"), 0o644)
	os.WriteFile(filepath.Join(viewsDir, "m-ordered.yml"), []byte("name: M\norder: 1\nfilters:\n  all: []\n"), 0o644)
	os.WriteFile(filepath.Join(viewsDir, "broken.yml"), []byte("name: [unclosed\n"), 0o644)
	os.WriteFile(filepath.Join(viewsDir, "ignored.txt"), []byte("x"), 0o644)

	views, err := (Vaults{ConfigDir: t.TempDir()}).ListViews(root)
	if err != nil {
		t.Fatal(err)
	}
	if len(views) != 3 {
		t.Fatalf("expected 3 views (broken+txt skipped), got %d", len(views))
	}
	var names []string
	for _, v := range views {
		names = append(names, v.Definition["name"].(string))
	}
	if names[0] != "M" || names[1] != "A" || names[2] != "Z" {
		t.Fatalf("order = %v", names)
	}
	// Defaults present as nulls.
	for _, v := range views {
		if v.Definition["icon"] != nil || v.Definition["color"] != nil || v.Definition["sort"] != nil {
			t.Fatalf("expected null icon/color/sort, got %#v", v.Definition)
		}
	}
}

func TestListViewsMissingDir(t *testing.T) {
	views, err := (Vaults{ConfigDir: t.TempDir()}).ListViews(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if views == nil || len(views) != 0 {
		t.Fatalf("expected empty non-nil slice, got %#v", views)
	}
}
