import type { ReactNode } from 'react'
import { useDragRegion } from '../hooks/useDragRegion'
import { isTauri } from '../mock-tauri'
import { SidebarNavIcons } from './LinuxTitlebar'
import { VaultMenu } from './status-bar/VaultMenu'
import type { VaultMenuProps } from './status-bar/vaultMenuTypes'

interface WorkspaceSidebarProps {
  children: ReactNode
  dark: boolean
  navigation?: ReactNode
  vaultMenu: VaultMenuProps
}

export function WorkspaceSidebar({ children, dark, navigation, vaultMenu }: WorkspaceSidebarProps) {
  const { dragRegionRef } = useDragRegion<HTMLDivElement>()
  const locale = vaultMenu.locale ?? 'en'

  return (
    <aside className={dark ? 'app__sidebar dark' : 'app__sidebar'} data-theme={dark ? 'dark' : undefined}>
      <div className="sidebar-header" ref={isTauri() ? dragRegionRef : undefined} data-testid="sidebar-header">
        <VaultMenu {...vaultMenu} placement="sidebar" dark={dark} />
        <SidebarNavIcons locale={locale} sidebarVisible showHistory={false} />
      </div>
      {navigation}
      <div className="sidebar-content">{children}</div>
    </aside>
  )
}
