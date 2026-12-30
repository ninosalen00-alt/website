import {useRef,useEffect} from 'react'
import {createPortal} from 'react-dom'
import {business,packages,peso,priceNote} from '../shared/catalog.js'
import './receipt.css'

export default function Agreement({booking:b,close}) {
  const dialog=useRef(null)
  useEffect(()=>{const el=dialog.current; el.showModal(); return ()=>el.close()},[])
  const pkg=packages.find(p=>p.id===b.packageId)
  const issued=new Date(b.createdAt).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'long',timeStyle:'short'})
  const due=new Date(b.eventDate+'T12:00:00Z')
  due.setUTCDate(due.getUTCDate()-3)
  return createPortal(<dialog className="rz-receipt" aria-labelledby="contract-title" ref={dialog} onCancel={close}>
    <div className="rz-receipt-tools"><button onClick={()=>window.print()}>Print / Save as PDF</button><button onClick={close}>Close agreement</button></div>
    <article className="rz-paper contract">
      <img src={business.logo} width="54" height="54" alt={business.boothName}/>
      <h2 id="contract-title">Say Riz 360 Photo/Videobooth Agreement</h2>
      <p>{b.reference} · {b.status} · Issued {issued} (Philippine time)</p>
      <p>This rental agreement is between {business.name}, operating {business.boothName}, and {b.fullName}.</p>
      <h3>Client and event</h3>
      <p>{b.fullName} · {b.phone}<br/>{b.eventType} · {b.venue}<br/>Event date and time: {b.eventDate} at {b.eventTime}<br/>Booth start time: {b.boothStart || 'To be confirmed'}</p>
      <h3>Package {pkg.id} · {pkg.name}{b.option && ' · '+b.option}</h3>
      <p>{pkg.inclusions.join(' · ')}<br/>Freebies: {pkg.freebies.join(' · ')}</p>
      <p>Package price: {peso(b.packagePrice)}<br/>Location fee: {peso(b.locationFee)}{b.status==='Pending' && ' (subject to owner review)'}<br/><strong>Booth total: {peso(b.total)}</strong>
      {pkg.extension && <><br/>Optional extension per hour: {peso(pkg.extension)}</>}
      {b.service==='Both' && <><br/>Digital printing is quoted separately.</>}</p>
      <p>{priceNote}</p>
      <h3>Booth provisions and payment</h3>
      <p>Free layout design, sintra board and backdrop design. Printed colored photos, unlimited shots, up to two photos printed per shot, and unlimited use of props.</p>
      <p>50% down payment. Full payment is due three days before the event ({due.toISOString().slice(0,10)}).<br/>Cancellation fee: {pkg.id===2?'To be confirmed by owner':peso(pkg.id===1?500:1000)}.</p>
      <p>GCash · Rizza Palmero · 09487605584<br/>PNB · Rizza P. Heraldo · 250-1101-81351</p>
      <p>{business.owner} · {business.phone}<br/>{business.address}<br/>Facebook: {business.boothName}</p>
      <div className="contract-sign"><span>{b.fullName}<br/>Client signature over printed name</span><span>Rizza P. Heraldo<br/>Owner signature</span></div>
    </article>
  </dialog>,document.body)
}
