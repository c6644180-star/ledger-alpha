import React, {useState} from 'react'
import {AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid} from 'recharts'
import {Edit3, LogOut, Plus, RefreshCw, Trash2} from 'lucide-react'
import './terminal.css'

const inr = (n, d=0) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:d}).format(Number(n)||0)
const val = h => Number(h.units)*Number(h.current_price)
const cost = h => Number(h.units)*Number(h.avg_cost)
const ret = h => cost(h) ? (val(h)-cost(h))/cost(h)*100 : 0
const pct = n => `${n>=0?'+':''}${n.toFixed(2)}%`
const tone = n => n>=0 ? 'gain' : 'loss'
const COLORS = ['#2962ff','#f7a600','#26c6da','#ab47bc','#66bb6a','#ff7043','#ec407a','#8d9bff']

export default function Dashboard({holdings, history, notice, refreshing, lastUpdated, onRefresh, onLogout, onEdit, onDelete, onAdd, children}){
  const [view,setView] = useState('all')
  const [range,setRange] = useState(0)
  const [picked,setPicked] = useState(null)
  const shown = view==='all' ? holdings : holdings.filter(h=>h.type===view)
  const total = shown.reduce((s,h)=>s+val(h),0)
  const paid = shown.reduce((s,h)=>s+cost(h),0)
  const sel = shown.find(h=>h.id===picked) || shown[0]
  const points = history.filter(p=>!range || Date.now()-new Date(p.recorded_at) <= range*864e5)
    .map(p=>({t:new Date(p.recorded_at).toLocaleDateString('en-IN',{day:'2-digit',month:'short'}), value:Number(p.value), invested:Number(p.invested)||null}))

  return <main className="tv">
    <header className="tv-bar glass">
      <strong>Ledger Alpha</strong>
      <div className="seg">{[['all','All'],['stock','Stocks'],['fund','Funds']].map(([k,l])=>
        <button key={k} aria-pressed={view===k} onClick={()=>setView(k)}>{l}</button>)}</div>
      <span className="grow"/>
      <small>{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}` : 'Not refreshed yet'}</small>
      <button onClick={onRefresh} disabled={refreshing}><RefreshCw className={refreshing?'spin':''}/>Refresh</button>
      <button className="primary" onClick={onAdd}><Plus/>Add</button>
      <button onClick={onLogout} aria-label="Log out"><LogOut/></button>
    </header>
    {notice && <p className="tv-note glass" role="status">{notice}</p>}

    <section className="tv-stats">
      {[['Portfolio value',inr(total)],['Invested',inr(paid)],['Profit / loss',inr(total-paid),tone(total-paid)],['Return',pct(paid?(total-paid)/paid*100:0),tone(total-paid)]]
        .map(([l,v,c])=><div className="glass" key={l}><span>{l}</span><b className={c}>{v}</b></div>)}
    </section>

    <div className="tv-grid">
      <aside className="glass watch">
        <h3>Watchlist</h3>
        {shown.map(h=><button key={h.id} aria-pressed={sel?.id===h.id} onClick={()=>setPicked(h.id)}>
          <span><b>{h.symbol}</b><small>{h.name}</small></span>
          <span><b>{inr(h.current_price,2)}</b><small className={tone(ret(h))}>{pct(ret(h))}</small></span>
        </button>)}
        {!shown.length && <p>Nothing here yet. Use Add to record a holding.</p>}
      </aside>

      <section className="glass chart">
        <div className="head"><h3>Whole portfolio history</h3>
          <div className="seg">{[[7,'1W'],[30,'1M'],[365,'1Y'],[0,'All']].map(([d,l])=>
            <button key={l} aria-pressed={range===d} onClick={()=>setRange(d)}>{l}</button>)}</div></div>
        <div className="plot">{points.length>1 ?
          <ResponsiveContainer><AreaChart data={points}>
            <defs><linearGradient id="tvfill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#2962ff" stopOpacity=".45"/><stop offset="1" stopColor="#2962ff" stopOpacity="0"/></linearGradient></defs>
            <CartesianGrid stroke="#ffffff10"/>
            <XAxis dataKey="t" stroke="#787b86" minTickGap={30} tick={{fontSize:11}}/>
            <YAxis orientation="right" stroke="#787b86" width={64} domain={['auto','auto']} tickFormatter={v=>new Intl.NumberFormat('en-IN',{notation:'compact'}).format(v)} tick={{fontSize:11}}/>
            <Tooltip formatter={v=>inr(v)} contentStyle={{background:'#131722',border:'1px solid #2a2e39'}}/>
            <Area name="Value" dataKey="value" stroke="#2962ff" strokeWidth={2} fill="url(#tvfill)"/>
            <Area name="Invested" dataKey="invested" stroke="#f7a600" strokeDasharray="5 4" fill="none"/>
          </AreaChart></ResponsiveContainer>
          : <p className="empty">The chart needs two saved prices. Press Refresh now and again later.</p>}</div>
      </section>

      <aside className="glass side">
        {sel && <><h3>{sel.symbol}</h3><p>{sel.name}</p>
          <dl>{[['Units',sel.units],['Average cost',inr(sel.avg_cost,2)],['Current price',inr(sel.current_price,2)],['Value',inr(val(sel))],['Profit / loss',inr(val(sel)-cost(sel))]]
            .map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
        <h3>Allocation</h3>
        <div className="alloc">{shown.map((h,i)=><i key={h.id} style={{flex:val(h),background:COLORS[i%8]}}/>)}</div>
        {shown.map((h,i)=><div className="key" key={h.id}><i style={{background:COLORS[i%8]}}/>{h.symbol}<span>{total?(val(h)/total*100).toFixed(1):0}%</span></div>)}
      </aside>
    </div>

    <section className="glass scroll">
      <table><thead><tr>{['Instrument','Units','Avg cost','Price','Value','Return',''].map((x,i)=><th key={i}>{x}</th>)}</tr></thead>
        <tbody>{shown.map(h=><tr key={h.id}>
          <td>{h.name}</td><td>{h.units}</td><td>{inr(h.avg_cost,2)}</td><td>{inr(h.current_price,2)}</td><td>{inr(val(h))}</td>
          <td className={tone(ret(h))}>{pct(ret(h))}</td>
          <td><button aria-label={`Edit ${h.name}`} onClick={()=>onEdit(h)}><Edit3/></button><button aria-label={`Delete ${h.name}`} onClick={()=>onDelete(h.id)}><Trash2/></button></td>
        </tr>)}</tbody></table>
    </section>
    {children}
  </main>
}