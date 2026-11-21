export type SidebarView = 'files' | 'search' | 'tags'

export const SIDEBAR_VIEW_EVENT = 'tolaria:sidebar-view'

export function readSidebarView(): SidebarView {
  const view = document.body.dataset.sidebarView
  return view === 'search' || view === 'tags' ? view : 'files'
}

export function dispatchSidebarView(view: SidebarView): void {
  window.dispatchEvent(new CustomEvent<SidebarView>(SIDEBAR_VIEW_EVENT, { detail: view }))
}
