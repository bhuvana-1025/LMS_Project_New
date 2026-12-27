import { PDFDocument } from 'pdf-lib'
import QRCode from 'qrcode'
import { get, name, date, fileURL } from './ui'
const image = async (src) => {
  let i = new Image()
  i.src = src
  await i.decode()
  return i
}
async function paper(pdf, d, cfg) {
  const canvas = document.createElement('canvas')
  canvas.width = 2526
  canvas.height = 1785
  const pen = canvas.getContext('2d')
  pen.scale(3, 3)
  function rect(x, y, w, h, color) {
    pen.fillStyle = color
    pen.fillRect(x, y, w, h)
  }
  function text(
    v,
    x,
    y,
    size = 11,
    bold = false,
    color = '#1a2040',
    align = 'left',
    width = 750,
    font = 'Inter',
  ) {
    pen.font = (bold ? '700 ' : '400 ') + size + 'px ' + font
    pen.textAlign = align
    pen.fillStyle = color
    pen.fillText(String(v ?? '—'), x, y, width)
  }
  rect(0, 0, 842, 595, 'white')
  const logo = await image('/nextgen.webp')
  const brand = (x, y, s) => pen.drawImage(logo, 611, 72, 376, 470, x, y, s, s * 1.25)
  async function sign(x, y) {
    if (cfg.signature) {
      let s = await image(fileURL(cfg.signature))
      // Fits the space above the line without stretching.
      const scale = Math.min(150 / s.naturalWidth, 46 / s.naturalHeight),
        w = s.naturalWidth * scale,
        h = s.naturalHeight * scale
      pen.drawImage(s, x - w / 2, y - 3 - h, w, h)
    }
    rect(x - 81, y, 162, 0.6, '#9394ac')
    text(cfg.signer, x, y + 15, 10, true, '#202343', 'center', 170)
  }
  async function add() {
    const img = await pdf.embedPng(canvas.toDataURL('image/png'))
    pdf.addPage([842, 595]).drawImage(img, { x: 0, y: 0, width: 842, height: 595 })
  }
  return { pen, text, rect, brand, sign, add }
}
const result = async (doc) => new Blob([await doc.save()], { type: 'application/pdf' })
// Draws one certificate. The PDF and the preview in Settings use the same drawing.
async function draw(d, c, url) {
  const pdf = await PDFDocument.create(),
    cfg = c.template || d.settings[0]
  const { pen, text, rect, brand, sign, add } = await paper(pdf, d, cfg),
    center = (v, y, s, b = true, color = '#181838', w = 680, font) =>
      text(v, 421, y, s, b, color, 'center', w, font)
  rect(0, 0, 842, 595, !c.template || c.template.border ? cfg.accent : '#151835')
  rect(13, 13, 816, 569, '#ffc436')
  rect(15, 15, 812, 565, 'white')
  rect(25, 25, 792, 545, cfg.accent)
  rect(26, 26, 790, 543, 'white')
  for (const x of [39, 778])
    for (const y of [40, 530]) {
      rect(x, y, 24, 24, cfg.accent)
      rect(x + 5, y + 5, 14, 14, '#ffc436')
    }
  brand(387, 36, 68)
  center(cfg.heading.toUpperCase(), 145, 12, true, cfg.accent)
  center('Certificate of ' + c.kind, 201, 38, true, '#191a3b', 725, 'Georgia')
  center('This certificate is presented to', 240, 14, false)
  const p = get(d.people, c.user)
  center(c.recipient || p?.name, 295, 34, true, cfg.accent)
  rect(243, 310, 356, 2, '#f8b912')
  if (p?.college) center(name(d.colleges, p.college), 336, 13, false)
  center(c.title || name(d.courses, c.course), 376, 21)
  // A course without a duration shows only the dates.
  const period = date(c.start) + '   –   ' + date(c.end)
  center([period, c.duration].filter(Boolean).join('     •     '), 401, 13, false)
  const qr = await image(await QRCode.toDataURL(url, { margin: 1, width: 400 }))
  pen.drawImage(qr, 122, 426, 85, 85)
  text('Scan to verify', 164, 526, 10, false, '#303850', 'center')
  await sign(665, 510)
  center(
    c.status === 'Approved' ? 'Issued ' + date(c.issued) : c.status.toUpperCase() + '  /  NOT VALID',
    480,
    12,
    true,
    cfg.accent,
  )
  center(c.id, 504, 9, false, '#484b65', 318)
  center('Learn Today. Lead Tomorrow.', 548, 11, false)
  return { pdf, add, canvas: pen.canvas }
}
export async function certificate(d, c, url) {
  const { pdf, add } = await draw(d, c, url)
  await add()
  return result(pdf)
}
export const certificateImage = async (d, c, url) =>
  (await draw(d, c, url)).canvas.toDataURL('image/jpeg', 0.9)
export async function makeReport(d, title, heads, rows, ext, f) {
  if (ext === 'csv') {
    const esc = (v) =>
      '"' +
      String(v ?? '')
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""') +
      '"'
    return new Blob(['\uFEFF' + [heads, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    })
  }
  if (ext === 'xlsx') {
    let Excel = (await import('exceljs')).default,
      book = new Excel.Workbook(),
      s = book.addWorksheet('Report')
    s.addRows([heads, ...rows])
    s.views = [{ state: 'frozen', ySplit: 1 }]
    s.columns.forEach((c) => (c.width = 26))
    s.getRow(1).eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF352E85' } }
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    })
    return new Blob([await book.xlsx.writeBuffer()], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  }
  let pdf = await PDFDocument.create(),
    size = 13,
    n = Math.max(1, Math.ceil(rows.length / size)),
    cfg = d.settings[0]
  for (let i = 0; i < n; i++) {
    const { pen, text, rect, brand, sign, add } = await paper(pdf, d, cfg)
    brand(36, 20, 56)
    text(cfg.heading, 108, 40, 12, true, cfg.accent)
    text(title, 108, 66, 23, true)
    text('Generated ' + date(new Date()), 803, 38, 11, false, '#4a5571', 'right')
    text(d.me.name + ' · ' + d.me.role, 803, 56, 10, false, '#4a5571', 'right')
    rect(36, 101, 770, 52, '#f3f3fd')
    text(rows.length + (rows.length === 1 ? ' record' : ' records'), 49, 123, 13, true)
    text((f.from || 'Start') + ' – ' + (f.to || 'Today'), 49, 141, 10)
    const slice = rows.slice(i * size, (i + 1) * size)
    const col = heads.findIndex(
      (x, k) =>
        slice.some((r) => /^[0-9]+%?$/.test(String(r[k]))) &&
        !x.includes('Register') &&
        x !== 'Period' &&
        x !== 'Date',
    )
    const nums =
      col >= 0
        ? slice.map((r) => parseInt(r[col]) || 0)
        : Object.values(
            slice.reduce((a, r) => {
              let v = r.at(-1)
              a[v] = (a[v] || 0) + 1
              return a
            }, {}),
          )
    if (slice.length === 1 && slice[0].some((x) => String(x).endsWith('%'))) {
      let n = 0
      heads.forEach((label, k) => {
        let cell = String(slice[0][k])
        if (!cell.endsWith('%')) return
        let x = 280 + n++ * 175
        text(label + '  ' + cell, x, 123, 11, true)
        rect(x, 134, 143, 6, '#d7d7f0')
        rect(x, 134, 1.43 * parseInt(cell), 6, cfg.accent)
      })
    } else {
      text(
        col >= 0 ? heads[col] + ' by row' : 'Records by ' + heads.at(-1).toLowerCase(),
        416,
        131,
        10,
        true,
        '#414564',
        'right',
        210,
      )
      nums.forEach((v, j) => {
        let h = (v / Math.max(...nums, 1)) * 26
        rect(430 + j * 28, 146 - h, 16, h, cfg.accent)
        text(v, 438 + j * 28, 143 - h, 8, true, '#202343', 'center', 26)
      })
    }
    const w = 770 / heads.length
    ;[heads, ...slice].forEach((r, j) => {
      let y = 168 + j * 23
      rect(36, y, 770, 23, j === 0 ? '#191c42' : j % 2 ? '#f7f8fc' : 'white')
      r.forEach((x, k) => {
        let str = String(x ?? '—')
        text(
          str.length > 55 ? str.slice(0, 54) + '…' : str,
          44 + k * w,
          y + 15,
          10,
          !j,
          j ? '#1c2540' : 'white',
          'left',
          w - 16,
        )
      })
    })
    await sign(698, 547)
    text('Edu Connect  /  ' + (i + 1) + ' of ' + n, 36, 560, 10, true, cfg.accent)
    await add()
  }
  return result(pdf)
}
