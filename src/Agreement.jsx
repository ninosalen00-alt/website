import {useRef,useEffect,useLayoutEffect} from 'react'
import {createPortal} from 'react-dom'
import {packages,peso} from '../shared/catalog.js'
import './receipt.css'

const provisions=['Free Lay Out Design','Free Sintra Board','Printed Colored Photos','Free Backdrop Design','Unlimited Shots','Maximum 2 Photos Print (per shot)','Unli Use of Props','50% Down payment','3 Days before event Full payment']
const rows=[
  ['Regular Photo w/ Standee','1 hr. Set up time,  2 hrs. Unli Photos'],
  ['Magnetic Photos','1 hr. Set up time,  2 hrs. Unli Photos'],
  ['Unli 360 Video Booth','2 hrs. Set up time, 3 hrs. Unli Video & Photos'],
  ['Magazine Booth','2 hrs. Set up time, 3 hrs. Unli Magnetic Photos'],
  ['Magic Mirror Booth','Free Telephone Video Booth (Unli Video Message)','2 hrs. Set up time, 3 hrs. Unli Regular Photos'],
  ['Magic Mirror Booth','Free Telephone Video Booth (Unli Video Message)','2 hrs. Set up time, 3 hrs. Unli Magnetic Photos'],
  ['Say Rizthetic','2 hrs. Set up time, 3 hrs. Unli Magnetic Photos','Free Telephone Video Booth (Unli Video Message)'],
  ['RO Booth','2 hrs. Set up time, 3 hrs.'],
  ['Kiddie Booth','2 hrs. Set up time, 3 hrs.'],
  ['3 in 1 Booth Front Angle, High Angle','& Video Message','2 hrs. Set up time, 3 hrs. Unli Video','Magnetic Photos'],
  ['LED 360 Videobooth','Free Telephone Video Booth, LED Enclosure','& Say Rizthetic Regular Photobooth. 2 hrs. Set up time, 3 hrs'],
  ['LED 360 + MAGAZINE BOOTH','Free Telephone Video Message','2 hrs. Set up time, 3 hrs','magnetic photos'],
]
const positions=[493,572,650,728,808,913,493,597,702,780,885,990]
function Field({x,y,end,value,size=24}) {
  const ref=useRef(null)
  useLayoutEffect(()=>{
    const el=ref.current
    el.removeAttribute('textLength')
    if(el.getComputedTextLength()>end-x-8) el.setAttribute('textLength',end-x-8)
  },[value,x,end])
  return <g><path d={`M${x} ${y+3}H${end}`} stroke="black" strokeWidth="2"/>
    <text ref={ref} x={x+4} y={y} fontWeight="400" fontSize={size} lengthAdjust="spacingAndGlyphs">{value}</text></g>
}
export default function Agreement({booking:b,close}) {
  const dialog=useRef(null)
  useEffect(()=>{const el=dialog.current;el.showModal();return ()=>el.close()},[])
  const issued=new Date(b.createdAt)
  const fmt=(d,options)=>d.toLocaleString('en-PH',{timeZone:'Asia/Manila',...options})
  const t=(x,y,str,size=21)=> <text key={x+'-'+y} x={x} y={y} fontSize={size}>{str}</text>
  const lines=(x,y,arr)=>arr.map((s,i)=>t(x,y+i*26,s))
  return createPortal(<dialog className="rz-receipt template-dialog" aria-label="Rental agreement" ref={dialog} onCancel={close}>
    <div className="rz-receipt-tools"><button onClick={()=>window.print()}>Print / Save as PDF</button><button onClick={close}>Close agreement</button></div>
    <svg className="contract original-form" viewBox="0 0 1334 1888" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Filled Say Riz rental agreement" fontFamily="Arial, sans-serif" fontWeight="bold" fill="#111">
    <rect width="1334" height="1888" fill="white"/>
    {t(107,87,'SAY RIZ 360 PHOTO/VIDEOBOOTH AGREEMENT',44)}
    {t(56,154,'This Photo/Videobooth Rental Agreement is dated on',23)}
    <Field x={657} end={857} y={153} value={fmt(issued,{dateStyle:'medium'})}/>
    {t(863,154,'time',23)}<Field x={919} end={1098} y={153} value={fmt(issued,{timeStyle:'short'})}/>
    {t(1103,154,'and is between',23)}{t(56,185,'Say Riz Photobooth and',23)}
    <Field x={329} end={655} y={184} value={b.fullName}/>{t(662,185,'(Client Name).',23)}
    {t(57,236,'Client Contact Information:',32)}
    {[
      ['Name:',156,861,b.fullName],['Event Venue:',261,890,b.venue],
      ['Date of booking/event:',422,920,b.eventDate],['Start time of Photo/Video booth:',570,965,b.boothStart],
      ['Kind of Event/Occasion:',431,944,b.eventType],
    ].map(([label,x,end,value],i)=><g key={label}>{t(57,279+42.5*i,label,31)}<Field x={x} end={end} y={279+42.5*i} value={value||''}/></g>)}
    {packages.map((p,i)=>{
      const x=i<6?45:667,y=positions[i], split=[8,9].includes(p.id)
      const priceX=[417,334,380,329,360,495,1040,1053,1053,1035,1028,1018][i]
      const priceY=y+([6,11].includes(p.id)?52:[10,12].includes(p.id)?78:0)
      const mark=(option)=>b.packageId===p.id && (!option||b.option===option)?'✓':''
      const optionLine=(yy,label,amount,opt)=><g>{t(925,yy,label,20)}{t(1065,yy,peso(amount),20)}<Field x={1156} end={1234} y={yy} value={mark(opt)} /></g>
      return <g key={p.id}><text x={x} y={y} fontSize="20"><tspan fill="#ad373d">Package {p.id}:</tspan> {rows[i][0]}</text>
      {rows[i].slice(1).map((s,j)=>t(x,y+(j+(split?2:1))*26,s,20))}
      {split?<>{optionLine(y,'Unli regular',p.price,'Regular')}{optionLine(y+26,'Unli Magnetic',p.magneticPrice,'Magnetic')}</>:
      <>{t(priceX,priceY,peso(p.price),20)}<Field x={priceX+85} end={Math.min(x+611,priceX+210)} y={priceY} value={p.id===3?mark('Regular'):mark()}/></>}
      {p.id===3 && <>{t(x,y+52,'With magnetic photos   '+peso(p.magneticPrice),20)}<Field x={329} end={490} y={y+52} value={mark('Magnetic')}/></>}
      </g>
    })}
    {lines(45,1095,['Cancellation for Package 1 & 2: P500','Cancellation for Package 2 to 12: P1000'])}
    {lines(45,1174,['The Photobooth / Videobooth provided:',...provisions.map(v=>'✓ '+v)])}
    {lines(45,1488,['Say Riz 360  PHOTO and VIDEOBOOTH','CONTACT INFORMATION:','Riz Palmero Heraldo','Facebook: Say Riz 360 Photo & Videobooth','Address: Real St., Pob. Sur, Paracale, Camarines Norte','Contact #: 09487605584'])}
    <g fill="#0875be">{t(813,1664,'Ⓖ',72)}{t(800,1755,'▣ PNB',29)}</g>
    {lines(905,1606,['GCash Details:','Account Name:    Rizza Palmero','Account Number: 09487605584'])}
    {lines(905,1721,['PNB BANK Details:','Account Name:    Rizza P. Heraldo','Account Number: 250-1101-81351'])}
    <Field x={45} end={384} y={1760} value={b.fullName}/>
    {t(45,1794,'OVERPRINTED NAME',24)}{t(45,1828,'CLIENT NAME & SIGNATURE',24)}
    {t(539,1794,'RIZZA P. HERALDO',24)}{t(627,1828,'OWNER',24)}
    </svg></dialog>,document.body)
}
