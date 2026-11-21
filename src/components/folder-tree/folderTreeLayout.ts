export const FOLDER_ROW_CONTENT_INSET = 4
export const FOLDER_ROW_CHEVRON_WIDTH = 24
export const FOLDER_ROW_ICON_SIZE = 16
export const FOLDER_ROW_ICON_GAP = 6
export const FOLDER_ROW_NESTING_INDENT = 16

const FOLDER_CONNECTOR_WIDTH = 1

export function getFolderDepthIndent(depth: number) {
  return depth * FOLDER_ROW_NESTING_INDENT
}

export function getFolderContentLeft(depth: number) {
  return getFolderDepthIndent(depth) + FOLDER_ROW_CHEVRON_WIDTH + FOLDER_ROW_CONTENT_INSET + FOLDER_ROW_ICON_GAP
}

export function getFolderConnectorLeft(depth: number) {
  return getFolderDepthIndent(depth)
    + FOLDER_ROW_CHEVRON_WIDTH
    + FOLDER_ROW_CONTENT_INSET
    + FOLDER_ROW_ICON_SIZE / 2
    - FOLDER_CONNECTOR_WIDTH / 2
}
