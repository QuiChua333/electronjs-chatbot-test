import { shell, dialog } from 'electron'
import { join } from 'path'
import ExcelJS from 'exceljs'

export class AppService {
  static async ping(): Promise<string> {
    return Promise.resolve('pong')
  }

  static async launchPostman(): Promise<void> {
    const postmanPath =
      process.platform === 'win32'
        ? join(process.env.LOCALAPPDATA ?? 'C:\\Users\\Public', 'Postman', 'Postman.exe')
        : process.platform === 'darwin'
          ? '/Applications/Postman.app'
          : '/usr/bin/postman'

    const error = await shell.openPath(postmanPath)
    if (error) throw new Error(error)
  }

  static async exportExcel(rows: Record<string, unknown>[]): Promise<string | null> {
    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Save Excel File',
      defaultPath: 'export.xlsx',
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    })

    if (canceled || !filePath) return null

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Sheet1')

    if (rows.length > 0) {
      sheet.columns = Object.keys(rows[0]).map((key) => ({
        header: key,
        key,
        width: 20
      }))
      sheet.getRow(1).font = { bold: true }
      sheet.addRows(rows)
    }

    await workbook.xlsx.writeFile(filePath)
    await shell.openPath(filePath)

    return filePath
  }
}
