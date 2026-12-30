import { useState } from 'react'
import { api } from './api.js'

export function ImagePicker({files, setFiles, disabled}) {
  return <div className="form-stack"><label>Sintra artwork (optional)
    <input type="file" multiple accept=".jpg,.jpeg,.png,.webp" disabled={disabled}
      onChange={e=>{const batch=Array.from(e.target.files); setFiles(prev=>prev.concat(batch)); e.target.value=''}} />
  </label><small>Choose JPG, PNG or WebP originals. You can add more photos later.</small>
  {files.length>0 && <ul>{files.map((f,i)=><li key={i} style={{overflowWrap:'anywhere'}}>{f.name}{' '}
    <button type="button" disabled={disabled} onClick={()=>setFiles(prev=>prev.filter((_,j)=>j!==i))}>Remove</button></li>)}</ul>}</div>
}

export async function uploadPhotos(ref,files,progress,saved) {
  const call=(action,body)=>api('photos/'+ref+'/'+action,body)
  for (const file of files) {
    progress('Uploading '+file.name)
    const chunk=Math.max(8*1024*1024, Math.ceil(file.size/10000))
    if (!file.size) throw new Error(file.name+' is empty.')
    const handle=await call('start',{name:file.name})
    try {
      for(let start=0,part=1;start<file.size;start+=chunk,part++) {
        const {url}=await call('part',{...handle,part})
        const result=await fetch(url,{method:'PUT',body:file.slice(start,start+chunk),credentials:'omit'})
        if(!result.ok) throw new Error('Storage refused the upload of '+file.name+'.')
        progress(file.name+' · '+Math.round(Math.min(start+chunk,file.size)/file.size*100)+'%')
      }
      await call('finish',handle)
      saved?.(file)
    } catch(error) {
      await call('abort',handle).catch(()=>{})
      throw error
    }
  }
}

export function BookingPhotos({reference,admin}) {
  const [open,setOpen]=useState(false), [items,setItems]=useState([]), [files,setFiles]=useState([])
  const [busy,setBusy]=useState(false), [msg,setMsg]=useState(''), [cursor,setCursor]=useState(null)
  const call=(action,body)=>api('photos/'+reference+'/'+action,body)
  async function list(next) {
    const page=await call('list',{cursor:next || undefined})
    setItems(prev=>next?prev.concat(page.files):page.files)
    setCursor(page.cursor)
  }
  async function run(fn) {
    setBusy(true); setMsg('')
    try { await fn() } catch(e) {setMsg(e.message)} finally {setBusy(false)}
  }
  return <section className="form-stack"><button type="button" className="button small" disabled={busy}
    aria-expanded={open} onClick={()=>{setOpen(!open); if(!open) run(()=>list())}}>Sintra photos</button>
    {open && <>{items.map(id=><button type="button" className="button small" key={id} style={{overflowWrap:'anywhere'}}
      onClick={()=>run(async()=>{const {url}=await call('download',{id}); window.location.assign(url)})}>{id.slice(37)}</button>)}
      {cursor && <button type="button" disabled={busy} onClick={()=>run(()=>list(cursor))}>Show more photos</button>}
      {!busy && !msg && !items.length && <small>No photos uploaded yet.</small>}
      {!admin && <><ImagePicker files={files} setFiles={setFiles} disabled={busy}/>
        {files.length>0 && <button type="button" className="button" disabled={busy} onClick={()=>run(async()=>{
          await uploadPhotos(reference,files,setMsg,f=>setFiles(prev=>prev.filter(item=>item!==f)))
          await list(); setMsg('Photos uploaded.')
        })}>Upload selected photos</button>}</>}
      <p role="status">{msg}</p></>}
    </section>
}
