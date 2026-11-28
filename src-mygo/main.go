package main

import (
	"log"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"

	"github.com/egoist/mygo"

	"tolaria/mygo/internal/applog"
)

func main() {
	// Desktop is the native window/dialog surface; Vaults is the read-only
	// business service (settings, workspace registry, vault scan). Later stages
	// add the note-write, search and git services.
	mygo.Bind(Desktop{})
	mygo.Bind(Vaults{})

	// `go tool mygo generate` builds this binary and runs it with MYGO_GENERATE
	// set; the app then only writes the TypeScript client and returns, so the
	// data-directory migration and window creation below must not run.
	if os.Getenv("MYGO_GENERATE") != "" {
		if err := mygo.App.Run(); err != nil {
			log.Fatal(err)
		}
		return
	}

	dataDir, err := resolveUserDataDir()
	if err != nil {
		log.Fatal(err)
	}
	logDir := filepath.Join(dataDir, "logs")
	if err := applog.Init(logDir); err != nil {
		log.Fatal(err)
	}
	defer applog.Close()
	applog.Info("Tolaria %s 启动 platform=%s/%s data=%s log=%s", mygo.App.Version(), runtime.GOOS, runtime.GOARCH, dataDir, applog.LogPath(logDir))
	defer func() {
		if recovered := recover(); recovered != nil {
			applog.Error("未捕获 panic: %v\n%s", recovered, debug.Stack())
			_ = applog.Close()
			panic(recovered)
		}
	}()

	// Remember the main window's frame in the Tauri-era window-state.json,
	// translating the old physical-pixel frame on first run.
	mygo.App.SetWindowStateStore(newWindowStateStore(dataDir))

	if !mygo.WebViewAvailable() {
		log.Fatal("Tolaria 需要系统的 WebView 运行时（Windows: Microsoft Edge WebView2 Runtime）")
	}
	applog.Info("webview available")

	if !mygo.App.RequestSingleInstanceLock() {
		applog.Warn("another instance holds the single-instance lock; exiting")
		return
	}
	applog.Info("single instance lock acquired")
	mygo.App.OnSecondInstance(func(args []string, workingDir string) {
		if w := getMainWindow(); w != nil {
			w.Show()
			w.Focus()
		}
	})

	// Quit goes through the page's unsaved-changes guard unless a session is
	// ending or the guard already approved it.
	mygo.App.OnBeforeQuit(func(e *mygo.QuitEvent) {
		if e.SessionEnding || exitApproved.Load() {
			return
		}
		e.PreventDefault()
		if w := getMainWindow(); w != nil {
			_ = exitRequested.Emit(w, ExitRequest{})
		}
	})

	mygo.App.WhenReady(func() {
		applog.Info("when ready: creating main window")
		w := mygo.NewWindow(appWindowOptions("Tolaria", "/"))
		protectWindow(w)
		setMainWindow(w)
		applog.Info("main window created")
	})

	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
