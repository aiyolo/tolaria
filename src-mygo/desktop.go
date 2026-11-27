package main

import (
	"context"
	"fmt"
	"net/url"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/egoist/mygo"
)

// CloseRequest is sent to a window's page when the user asks to close it. The
// page runs the unsaved-changes guard and then calls Desktop.ApproveClose, or
// leaves the window open.
type CloseRequest struct {
	WindowID int `json:"windowId"`
}

// ExitRequest is sent to the main window's page when the application is asked
// to quit. The page runs the exit guard and then calls Desktop.RequestExit.
type ExitRequest struct{}

var (
	closeRequested = mygo.NewEvent[CloseRequest]("desktop:close-requested")
	exitRequested  = mygo.NewEvent[ExitRequest]("app://exit-requested")
)

// exitApproved is set once the frontend's exit guard approves quitting, so the
// OnBeforeQuit listener lets the quit through instead of asking again.
var exitApproved atomic.Bool

// closeGates remembers which windows may close next. A window's OnClose
// listener prevents the close and asks its page, which approves it through
// ApproveClose; the bypass is consumed by the next OnClose.
var closeGates gateSet

type gateSet struct {
	mu    sync.Mutex
	allow map[int]bool
}

func (g *gateSet) permit(id int) {
	g.mu.Lock()
	if g.allow == nil {
		g.allow = map[int]bool{}
	}
	g.allow[id] = true
	g.mu.Unlock()
}

func (g *gateSet) consume(id int) bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.allow[id] {
		delete(g.allow, id)
		return true
	}
	return false
}

// mainWindow is the application's primary window, used to route the app-level
// exit request to the page that runs the guard.
var (
	mainMu     sync.Mutex
	mainWindow *mygo.Window
)

func setMainWindow(w *mygo.Window) {
	mainMu.Lock()
	mainWindow = w
	mainMu.Unlock()
}

func getMainWindow() *mygo.Window {
	mainMu.Lock()
	defer mainMu.Unlock()
	return mainWindow
}

func requireMainWindow(ctx context.Context) error {
	if caller := mygo.CallerWindow(ctx); caller != nil && caller != getMainWindow() {
		return fmt.Errorf("此操作仅在主窗口可用")
	}
	return nil
}

// callerWindow returns the window that issued the call, falling back to the main
// window so dialogs and window controls keep working from helper surfaces.
func callerWindow(ctx context.Context) *mygo.Window {
	if w := mygo.CallerWindow(ctx); w != nil {
		return w
	}
	return getMainWindow()
}

// Desktop is the native desktop surface bound to the frontend: window controls
// beyond the built-in ones, system dialogs, file-manager actions, clipboard,
// app metadata, and the close/exit protection handshake. Business data services
// (vaults, notes, git, AI agents) are added in later migration stages.
type Desktop struct{}

// AppVersion returns the application version reported by MyGo, which `mygo
// dev` and `mygo build` take from mygo.json.
func (Desktop) AppVersion() string { return mygo.App.Version() }

// AppName returns the application name from mygo.json.
func (Desktop) AppName() string { return mygo.App.Name() }

// Platform reports the runtime OS so the frontend can pick platform behaviour
// without relying on the (now absent) Tauri platform global.
func (Desktop) Platform() string { return runtime.GOOS }

// PickFiles shows the system open dialog for files. It returns the chosen
// absolute paths, or an empty slice when the user cancels.
func (Desktop) PickFiles(ctx context.Context, title string, extensions []string, multiple bool) ([]string, error) {
	paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:   callerWindow(ctx),
		Title:    title,
		Multiple: multiple,
		Filters:  extensionFilters(extensions),
	})
	if err != nil {
		return nil, err
	}
	return paths, nil
}

// PickFolder shows the system folder picker and returns the chosen directory,
// or "" when the user cancels.
func (Desktop) PickFolder(ctx context.Context, title string, defaultPath string) (string, error) {
	paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:      callerWindow(ctx),
		Title:       title,
		DefaultPath: defaultPath,
		Directory:   true,
	})
	if err != nil {
		return "", err
	}
	if len(paths) == 0 {
		return "", nil
	}
	return paths[0], nil
}

// SaveFile shows the system save dialog and returns the chosen path, or ""
// when the user cancels.
func (Desktop) SaveFile(ctx context.Context, title string, defaultName string, defaultPath string, extensions []string) (string, error) {
	path, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
		Parent:      callerWindow(ctx),
		Title:       title,
		DefaultPath: firstNonEmpty(defaultPath, defaultName),
		Filters:     extensionFilters(extensions),
	})
	if err != nil {
		return "", err
	}
	return path, nil
}

// RevealInFolder highlights a path in the OS file manager.
func (Desktop) RevealInFolder(path string) error {
	if strings.TrimSpace(path) == "" {
		return fmt.Errorf("路径为空")
	}
	mygo.Shell.ShowItemInFolder(path)
	return nil
}

// OpenPath opens a path with its default application.
func (Desktop) OpenPath(path string) error {
	return mygo.Shell.OpenPath(path)
}

// OpenUrl opens an external URL in the user's browser.
func (Desktop) OpenUrl(raw string) error {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme == "" {
		return fmt.Errorf("无效的链接")
	}
	switch u.Scheme {
	case "http", "https", "mailto":
		return mygo.Shell.OpenExternal(u.String())
	default:
		return fmt.Errorf("不支持的链接协议: %s", u.Scheme)
	}
}

// ReadTextFromClipboard returns the clipboard's text.
func (Desktop) ReadTextFromClipboard() string { return mygo.Clipboard.ReadText() }

// WriteTextToClipboard writes text to the clipboard.
func (Desktop) WriteTextToClipboard(text string) { mygo.Clipboard.WriteText(text) }

// MinimizeWindow minimizes the calling window.
func (Desktop) MinimizeWindow(ctx context.Context) error {
	if w := callerWindow(ctx); w != nil {
		w.Minimize()
	}
	return nil
}

// ToggleMaximizeWindow toggles the calling window's maximized state.
func (Desktop) ToggleMaximizeWindow(ctx context.Context) error {
	if w := callerWindow(ctx); w != nil {
		w.ToggleMaximize()
	}
	return nil
}

// IsMaximized reports whether the calling window is maximized.
func (Desktop) IsMaximized(ctx context.Context) bool {
	if w := callerWindow(ctx); w != nil {
		return w.IsMaximized()
	}
	return false
}

// IsFullscreen reports whether the calling window is fullscreen.
func (Desktop) IsFullscreen(ctx context.Context) bool {
	if w := callerWindow(ctx); w != nil {
		return w.IsFullScreen()
	}
	return false
}

// SetTitle updates the calling window's title.
func (Desktop) SetTitle(ctx context.Context, title string) error {
	if w := callerWindow(ctx); w != nil {
		w.SetTitle(title)
	}
	return nil
}

// CloseWindow asks the calling window to close; this runs the close handshake.
func (Desktop) CloseWindow(ctx context.Context) error {
	if w := callerWindow(ctx); w != nil {
		w.Close()
	}
	return nil
}

// ApproveClose lets the calling window close after its page ran the guard.
func (Desktop) ApproveClose(ctx context.Context) {
	win := mygo.CallerWindow(ctx)
	if win == nil {
		return
	}
	closeGates.permit(win.ID())
	win.Close()
}

// RequestExit quits the application after the frontend's exit guard approved
// it: every window bypasses its close guard and the quit is not asked again.
func (Desktop) RequestExit(ctx context.Context) error {
	if err := requireMainWindow(ctx); err != nil {
		return err
	}
	exitApproved.Store(true)
	for _, w := range mygo.Windows() {
		closeGates.permit(w.ID())
	}
	mygo.App.Quit()
	return nil
}

// RelaunchApp restarts the application (used by "restart to apply" flows).
func (Desktop) RelaunchApp() error {
	mygo.App.Relaunch()
	return nil
}

// appWindowOptions returns the frameless-with-custom-controls window options.
// Tolaria draws its own title bar on Windows and Linux, so the native frame is
// hidden and the page owns the chrome via CSS app-region dragging.
func appWindowOptions(title, pageURL string) mygo.WindowOptions {
	opts := mygo.WindowOptions{
		Title:             title,
		URL:               pageURL,
		Width:             1400,
		Height:            900,
		MinWidth:          480,
		MinHeight:         400,
		BackgroundColor:   "#f7f6f3",
		TitleBarStyle:     mygo.TitleBarHidden,
		HideWindowButtons: true,
		TitleBarHeight:    36,
	}
	if runtime.GOOS == "darwin" {
		opts.TrafficLightPosition = &mygo.Point{X: 18, Y: 24}
	}
	if title == "Tolaria" && pageURL == "/" {
		opts.StateKey = mainStateKey
	}
	return opts
}

// protectWindow installs the close handshake, permission policy and navigation
// guard on a window.
func protectWindow(w *mygo.Window) {
	w.OnClose(func(e *mygo.CloseEvent) {
		if closeGates.consume(w.ID()) {
			return
		}
		e.PreventDefault()
		_ = closeRequested.Emit(w, CloseRequest{WindowID: w.ID()})
	})
	page := w.Page()
	if page == nil {
		return
	}
	page.SetPermissionHandler(func(mygo.PermissionRequest) bool { return false })
	page.SetWindowOpenHandler(func(mygo.WindowOpenRequest) *mygo.WindowOptions { return nil })
	page.OnWillNavigate(func(e *mygo.NavigateEvent) {
		if !allowNavigation(e.URL, mygo.IsDev()) {
			e.PreventDefault()
		}
	})
}

// allowNavigation reports whether a page may navigate to raw. The app's own
// pages (custom scheme, dev-server loopback, about/data/blob) are allowed;
// every other target is blocked so the webview never leaves the app.
func allowNavigation(raw string, isDev bool) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return false
	}
	appPage := u.Path == "/" || u.Path == "/index.html"
	switch u.Scheme {
	case "":
		return u.Host == "" && (appPage || u.Path == "index.html")
	case "mygo":
		return u.Host == "localhost" && appPage
	case "about":
		return trimmed == "about:blank"
	case "data", "blob":
		return true
	case "http", "https":
		if runtime.GOOS == "windows" && u.Scheme == "http" && u.Host == "mygo.localhost" {
			return appPage
		}
		if !isDev {
			return false
		}
		host := u.Hostname()
		return host == "127.0.0.1" || host == "localhost" || host == "::1"
	default:
		return false
	}
}

// extensionFilters turns a list of bare extensions into a single dialog filter;
// an empty list yields no filter.
func extensionFilters(extensions []string) []mygo.FileFilter {
	cleaned := make([]string, 0, len(extensions))
	for _, ext := range extensions {
		ext = strings.TrimSpace(strings.TrimPrefix(ext, "."))
		if ext != "" {
			cleaned = append(cleaned, ext)
		}
	}
	if len(cleaned) == 0 {
		return nil
	}
	return []mygo.FileFilter{{Name: "Files", Extensions: cleaned}}
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
