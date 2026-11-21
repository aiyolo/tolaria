export type SidebarView = 'files' | 'search'

export const SIDEBAR_VIEW_EVENT = 'tolaria:sidebar-view'

export function readSidebarView(): SidebarView {
  return document.body.dataset.sidebarView === 'search' ? 'search' : 'files'
}

export function dispatchSidebarView(view: SidebarView): void {
  window.dispatchEvent(new CustomEvent<SidebarView>(SIDEBAR_VIEW_EVENT, { detail: view }))
}
