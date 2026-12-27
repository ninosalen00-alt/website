import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Printer, X } from 'lucide-react'
import { business, peso, priceNote } from '../shared/catalog.js'
import './receipt.css'

const confirmation = 'Bookings are subject to confirmation by Riz Digital Printing.'
const dateFormat = new Intl.DateTimeFormat('en-PH', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'Asia/Manila',
})
const timeFormat = new Intl.DateTimeFormat('en-PH', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Manila',
})

// Screen, print and file share the same snapshot of the server's booking.
function receiptData(b) {
  const at = new Date(b.eventDate + 'T' + b.eventTime + ':00+08:00')
  const both = b.service === 'Both'
  const item = b.packageName || 'Digital Printing'
  const amount = (value) => (value == null ? 'To be confirmed' : peso(value))
  return {
    reference: b.reference,
    status: b.status,
    issued: dateFormat.format(new Date(b.createdAt)),
    client: [b.fullName, '@' + b.username, b.phone],
    event: [b.eventType, dateFormat.format(at) + ' · ' + timeFormat.format(at), b.venue],
    rows: [
      [b.option ? item + ' (' + b.option + ')' : item, amount(b.packagePrice)],
      ...(both ? [['Digital Printing', 'To be confirmed']] : []),
      ['Location fee', amount(b.locationFee)],
      [both ? 'Booth total' : 'Total', amount(b.total)],
    ],
  }
}

export default function Receipt({ booking, onClose }) {
  const dialog = useRef(null)
  const logo = useRef(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const data = receiptData(booking)

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  async function save() {
    setSaving(true)
    setFailed(false)
    try {
      await downloadReceipt(data, logo.current)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <dialog
      className="rz-receipt"
      ref={dialog}
      aria-labelledby="rz-receipt-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
    >
      <div className="rz-receipt-tools">
        <button type="button" onClick={() => window.print()}>
          <Printer /> Print
        </button>
        <button type="button" disabled={saving} onClick={save}>
          <Download /> {saving ? 'Saving…' : 'Save as PDF'}
        </button>
        <button type="button" onClick={onClose} aria-label="Close receipt">
          <X />
        </button>
      </div>
      {failed && (
        <div className="rz-receipt-error" role="alert">
          Couldn’t create the PDF. Try again or select Print and choose Save as PDF.
        </div>
      )}
      <article className="rz-paper">
        <div className="rz-brand">
          <img ref={logo} src={business.logo} alt="" width="66" height="66" />
          <div>
            <strong>{business.name}</strong>
            <b>{business.boothName}</b>
            <div>{business.address}</div>
            <div>{business.phone}</div>
          </div>
        </div>
        <div className="rz-ref">
          <div>
            <h2 id="rz-receipt-title">Booking receipt</h2>
            <strong>{data.reference}</strong>
            <div>Issued {data.issued}</div>
          </div>
          <span data-status={data.status}>{data.status}</span>
        </div>
        <div className="rz-parties">
          {['Client', 'Event'].map((group, i) => (
            <div key={group}>
              <h3>{group}</h3>
              {(i ? data.event : data.client).map((line, n) => (
                <div key={n}>{line}</div>
              ))}
            </div>
          ))}
        </div>
        <table>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map(([item, value]) => (
              <tr key={item}>
                <th scope="row">{item}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="rz-terms">
          {priceNote}
          <br />
          {confirmation}
        </div>
        <div className="rz-signature">{business.owner}</div>
      </article>
    </dialog>,
    document.body,
  )
}

// Load the PDF library and embedded fonts only for a requested download.
async function loadAsset(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error('Receipt assets unavailable')
  return new Uint8Array(await response.arrayBuffer())
}

async function downloadReceipt(data, logo) {
  const [{ jsPDF }, regular, bold] = await Promise.all([
    import('jspdf'),
    loadAsset('/fonts/Inter-400.ttf'),
    loadAsset('/fonts/Inter-700.ttf'),
    logo.decode(),
  ])
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true })
  pdf.setProperties({ title: 'Booking receipt ' + data.reference, author: business.name })
  for (const [style, font] of [
    ['normal', regular],
    ['bold', bold],
  ]) {
    const file = 'Inter-' + style + '.ttf'
    // jsPDF's virtual file system accepts binary strings.
    let bytes = ''
    for (let i = 0; i < font.length; i += 8192) {
      bytes += String.fromCharCode(...font.subarray(i, i + 8192))
    }
    pdf.addFileToVFS(file, bytes)
    pdf.addFont(file, 'Inter', style)
  }

  const left = 44,
    right = pdf.internal.pageSize.width - left
  function text(value, x, y, size, weight = 'normal', align = 'left', width = right - left) {
    pdf.setFont('Inter', weight).setFontSize(size)
    const lines = pdf.splitTextToSize(value, width)
    pdf.text(lines, x, y, { align, lineHeightFactor: 1.4 })
    return y + lines.length * size * 1.4
  }
  function rule(y, thickness = 0.5) {
    pdf.setLineWidth(thickness).line(left, y, right, y)
  }

  // Match the round, 60-point mark at 360 dpi, independent of source JPEG metadata.
  const mark = document.createElement('canvas')
  mark.width = mark.height = 300
  const ctx = mark.getContext('2d')
  ctx.arc(150, 150, 150, 0, Math.PI * 2)
  ctx.clip()
  ctx.drawImage(logo, 0, 0, 300, 300)
  pdf.addImage(mark, 'PNG', left, 43, 60, 60)
  text(business.name, left + 74, 58, 17, 'bold')
  text(business.boothName, left + 74, 75, 11, 'bold')
  text(business.address, left + 74, 91, 9.5)
  text(business.phone, left + 74, 105, 9.5)
  rule(125, 1.6)
  text('BOOKING RECEIPT', left, 151, 9, 'bold')
  text(data.reference, left, 177, 19, 'bold')
  text('Issued ' + data.issued, left, 196, 10)
  pdf.setLineWidth(0.8).roundedRect(right - 95, 148, 95, 26, 13, 13)
  text(data.status, right - 47.5, 165, 10, 'bold', 'center')
  rule(217)

  function details(title, lines, x) {
    text(title, x, 241, 9, 'bold')
    let y = 262
    for (const [i, line] of lines.entries()) {
      // Match HTML whitespace so pasted line breaks cannot push a receipt off the page.
      const value = line.replace(/\s+/g, ' ').normalize()
      const weight = i === 0 ? 'bold' : 'normal'
      pdf.setFont('Inter', weight).setFontSize(10.5)
      const font = pdf.getFont().metadata
      if ([...value].some((c) => !font.characterToGlyph(c.codePointAt(0)))) {
        y = nativeText(pdf, value, x, y, weight) + 2
      } else {
        const size = pdf.splitTextToSize(value, 236).length > 9 ? 9 : 10.5
        y = text(value, x, y, size, weight, 'left', 236) + 2
      }
    }
    return y
  }
  let y = Math.max(details('CLIENT', data.client, left), details('EVENT', data.event, 310)) + 18
  text('ITEM', left, y, 9, 'bold')
  text('AMOUNT', right, y, 9, 'bold', 'right')
  rule(y + 10, 1.2)
  y += 33
  data.rows.forEach(([item, amount], i) => {
    const total = i === data.rows.length - 1
    const size = total ? 14 : 11
    const weight = total ? 'bold' : 'normal'
    text(amount, right, y, size, weight, 'right')
    y = text(item, left, y, size, weight, 'left', 360)
    rule(y - 2, total ? 1.2 : 0.4)
    y += 21
  })
  y = text(priceNote, left, y, 10)
  y = text(confirmation, left, y + 5, 10)
  pdf.setLineWidth(0.65).line(right - 180, y + 52, right, y + 52)
  text(business.owner, right - 90, y + 69, 11, 'bold', 'center')
  pdf.save(data.reference + '.pdf')
}

// jsPDF omits text after an unsupported glyph. Use device font fallback for
// that field only, keeping the rest of the PDF searchable.
function nativeText(pdf, value, x, y, weight) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const font = weight + ' 40px "Inter Variable", sans-serif'
  ctx.font = font
  const lines = ['']
  for (const { segment } of new Intl.Segmenter().segment(value)) {
    const next = lines.at(-1) + segment
    if (ctx.measureText(next).width > 936) lines.push(segment)
    else lines[lines.length - 1] = next
  }
  canvas.width = 944
  canvas.height = lines.length * 56
  ctx.font = font
  lines.forEach((line, i) => ctx.fillText(line, 4, 41 + i * 56))
  const height = Math.min(154, canvas.height / 4)
  pdf.addImage(canvas, 'PNG', x, y - 10, 236, height)
  return y + height
}
