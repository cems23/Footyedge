"use client"

import { useState } from 'react'
import type { MomentumEvent, MomentumPoint, PressureStats } from '@/lib/match/momentum'

type LiveEvent = MomentumEvent & { icon: string }

type MomentumResponse = {
  available: boolean
  status: string
  minute: number | null
  homeGoals: number
  awayGoals: number
  homeTeam: string
  awayTeam: string
  reason?: string
  eventMomentum?: MomentumPoint[]
  events?: LiveEvent[]
  stats?: { home: PressureStats; away: PressureStats }
  pressure?: { home: number; away: number; available: boolean }
  cached?: boolean
  cachedAt?: string
}

const BG = '#070d1a'
const CARD = '#0d1e35'
const BORDER = '#1a2e4a'
const GREEN = '#00c878'
const BLUE = '#64b5f6'
const GOLD = '#ffb400'
const TEXT = '#e8eaf6'
const MUTED = '#8ba1bc'

function statValue(value: number | null | undefined, suffix = '') {
  return value === null || value === undefined ? '—' : `${value}${suffix}`
}

function chartCoordinates(points: MomentumPoint[], axisEnd: number) {
  const width = 720
  const left = 42
  const right = 16
  const middle = 104
  const amplitude = 78
  const x = (minute: number) => left + (Math.min(Math.max(minute, 0), axisEnd) / axisEnd) * (width - left - right)
  const y = (value: number) => middle - (Math.max(-100, Math.min(100, value)) / 100) * amplitude
  const all = points.length ? points : [{ minute: 0, value: 0 }, { minute: axisEnd, value: 0 }]
  const withEnd = all[all.length - 1].minute < axisEnd ? [...all, { minute: axisEnd, value: all[all.length - 1].value }] : all
  // Los cambios de eventos no son una medición continua. Una curva escalonada
  // comunica mejor que la ventaja cambia en un minuto concreto, no entre dos.
  const toPath = (transform: (value: number) => number) => withEnd.map((point, index) => {
    const currentY = y(transform(point.value))
    if (index === 0) return `M ${x(point.minute)} ${currentY}`
    return `H ${x(point.minute)} V ${currentY}`
  }).join(' ')
  const toArea = (transform: (value: number) => number) => {
    const line = toPath(transform)
    return `${line} L ${x(withEnd[withEnd.length - 1].minute)} ${middle} L ${x(withEnd[0].minute)} ${middle} Z`
  }
  return { width, left, right, middle, x, y, all: withEnd, homeLine: toPath(value => Math.max(value, 0)), awayLine: toPath(value => Math.min(value, 0)), homeArea: toArea(value => Math.max(value, 0)), awayArea: toArea(value => Math.min(value, 0)) }
}

function getMomentumRead(pressure: MomentumResponse['pressure'] | undefined, homeTeam: string, awayTeam: string, spanish: boolean) {
  if (!pressure?.available) {
    return { team: null, color: MUTED, value: 50, label: spanish ? 'Aún no hay estadísticas suficientes' : 'Not enough live stats yet', detail: spanish ? 'Esperando acciones de juego confirmadas' : 'Waiting for confirmed match actions' }
  }
  const difference = pressure.home - pressure.away
  const homeLeading = difference > 0
  const absolute = Math.abs(difference)
  const team = homeLeading ? homeTeam : awayTeam
  const color = homeLeading ? BLUE : GOLD
  const strength = absolute >= 42
    ? (spanish ? 'DOMINIO CLARO' : 'CLEAR CONTROL')
    : absolute >= 25
      ? (spanish ? 'PRESIÓN SOSTENIDA' : 'SUSTAINED PRESSURE')
      : absolute >= 12
        ? (spanish ? 'VENTAJA LEVE' : 'SLIGHT EDGE')
      : (spanish ? 'PARTIDO EQUILIBRADO' : 'BALANCED MATCH')
  return {
    team: absolute < 12 ? null : team,
    color: absolute < 12 ? '#d4ddea' : color,
    value: homeLeading ? pressure.home : pressure.away,
    label: strength,
    detail: absolute < 12
      ? (spanish ? 'Ningún equipo impone presión sostenida' : 'Neither side has sustained pressure')
      : (spanish ? `${team} concentra la presión actual` : `${team} has the current pressure`),
  }
}

function PressureStat({ label, home, away }: { label: string; home: number | null | undefined; away: number | null | undefined }) {
  const homeNumber = home ?? 0
  const awayNumber = away ?? 0
  const total = homeNumber + awayNumber
  const homeWidth = total > 0 ? Math.round((homeNumber / total) * 100) : 50
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '42px minmax(82px, 1fr) 42px', gap: 9, alignItems: 'center' }}>
      <span style={{ color: BLUE, fontSize: 13, fontWeight: 800, textAlign: 'right' }}>{statValue(home)}</span>
      <div>
        <div style={{ color: MUTED, fontSize: 9, letterSpacing: .7, textAlign: 'center', marginBottom: 5, textTransform: 'uppercase' }}>{label}</div>
        <div style={{ display: 'flex', height: 6, overflow: 'hidden', borderRadius: 99, background: '#081426' }}>
          <span style={{ width: `${homeWidth}%`, background: BLUE, opacity: home === null || home === undefined ? .25 : 1 }} />
          <span style={{ flex: 1, background: GOLD, opacity: away === null || away === undefined ? .25 : 1 }} />
        </div>
      </div>
      <span style={{ color: GOLD, fontSize: 13, fontWeight: 800 }}>{statValue(away)}</span>
    </div>
  )
}

export function GameMomentum({ matchId, lang, homeTeam, awayTeam }: { matchId: string; lang: string; homeTeam: string; awayTeam: string }) {
  const [data, setData] = useState<MomentumResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const spanish = lang !== 'en'

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/api/match/${matchId}/momentum`)
      const body = await response.json()
      if (!response.ok) throw new Error(body.error === 'MOMENTUM_PRO_REQUIRED'
        ? (spanish ? 'Esta función requiere el plan Pro.' : 'This feature requires the Pro plan.')
        : (body.error ?? (spanish ? 'No se pudo cargar el pulso.' : 'Could not load the pulse.')))
      setData(body)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (spanish ? 'No se pudo cargar el pulso.' : 'Could not load the pulse.'))
    } finally {
      setLoading(false)
    }
  }

  const buttonLabel = data ? (spanish ? 'Actualizar pulso' : 'Refresh pulse') : (spanish ? 'Cargar pulso' : 'Load pulse')
  const minute = data?.minute ?? 0
  const axisEnd = Math.max(90, minute > 90 ? 120 : 90)
  const chart = chartCoordinates(data?.eventMomentum ?? [], axisEnd)
  const recentEvents = (data?.events ?? []).slice(-8)
  const decisiveEvents = (data?.events ?? []).filter((event) => event.type === 'goal' || event.type === 'red_card')
  const hasDecisiveTimeline = decisiveEvents.length > 0
  const freshAt = data?.cachedAt ? new Date(data.cachedAt).toLocaleTimeString(spanish ? 'es-ES' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : null
  const momentumRead = getMomentumRead(data?.pressure, data?.homeTeam ?? homeTeam, data?.awayTeam ?? awayTeam, spanish)

  return (
    <section aria-label={spanish ? 'Pulso del partido' : 'Match pulse'} style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, overflow: 'hidden' }}>
      <div style={{ padding: '18px 20px', borderBottom: `1px solid ${BORDER}`, background: 'linear-gradient(110deg, rgba(0,200,120,0.10), rgba(13,30,53,0) 52%)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ color: GREEN, fontSize: 11, letterSpacing: 2, fontWeight: 700 }}>{spanish ? '// LIVE MATCH PULSE' : '// LIVE MATCH PULSE'}</div>
          <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontWeight: 400, letterSpacing: 1, fontSize: 27, margin: '5px 0 0', color: TEXT }}>{spanish ? 'Pulso del partido' : 'Match momentum'}</h2>
        </div>
        <button type="button" onClick={load} disabled={loading} aria-busy={loading} style={{ background: loading ? '#173c35' : GREEN, border: 'none', borderRadius: 8, color: BG, fontFamily: 'inherit', fontWeight: 700, padding: '10px 14px', cursor: loading ? 'wait' : 'pointer', minWidth: 150 }}>
          {loading ? (spanish ? 'Cargando…' : 'Loading…') : buttonLabel}
        </button>
      </div>

      {!data && !loading && !error && (
        <div style={{ padding: 24, color: '#8ba1bc', fontSize: 12, lineHeight: 1.7 }}>
          {spanish
            ? 'Carga bajo demanda los eventos confirmados y la presión estadística del partido. El resultado se comparte durante cinco minutos para proteger la cuota de API-Football.'
            : 'Load confirmed match events and statistical pressure on demand. The result is shared for five minutes to protect the API-Football quota.'}
        </div>
      )}

      {loading && <div role="status" style={{ minHeight: 300, display: 'grid', placeItems: 'center', color: '#8ba1bc', fontSize: 12 }}>{spanish ? 'Consultando datos en directo…' : 'Fetching live data…'}</div>}

      {!loading && error && (
        <div role="alert" style={{ padding: 24, color: '#ff9b9b', fontSize: 12 }}>
          {error}
          <button type="button" onClick={load} style={{ display: 'block', marginTop: 12, color: GREEN, background: 'transparent', border: `1px solid ${GREEN}`, borderRadius: 6, padding: '7px 10px', cursor: 'pointer', fontFamily: 'inherit' }}>{spanish ? 'Reintentar' : 'Retry'}</button>
        </div>
      )}

      {!loading && data && !data.available && (
        <div style={{ padding: 24 }}>
          <div style={{ color: '#e8eaf6', fontWeight: 700, marginBottom: 8 }}>{homeTeam} — {awayTeam}</div>
          <p style={{ color: '#8ba1bc', fontSize: 12, margin: 0 }}>{data.reason ?? (spanish ? 'El pulso no está disponible todavía.' : 'The pulse is not available yet.')}</p>
        </div>
      )}

      {!loading && data?.available && (
        <div style={{ padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', alignItems: 'center', gap: 12, paddingBottom: 14 }}>
            <div style={{ textAlign: 'right', color: BLUE, fontSize: 14, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.homeTeam}</div>
            <div style={{ color: '#f2f6ff', fontFamily: "'Bebas Neue', sans-serif", fontSize: 38, letterSpacing: 2, whiteSpace: 'nowrap' }}>{data.homeGoals} - {data.awayGoals}</div>
            <div style={{ color: GOLD, fontSize: 14, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.awayTeam}</div>
          </div>

          <div style={{ border: `1px solid ${momentumRead.color}55`, background: `linear-gradient(100deg, ${momentumRead.color}24, rgba(8,20,38,.28))`, borderRadius: 12, padding: '13px 14px', marginBottom: 20, display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto', alignItems: 'center', gap: 12 }}>
            <div style={{ color: data.status === 'FT' ? MUTED : '#ff6f6f', fontWeight: 800, fontSize: 10, letterSpacing: 1 }}>{data.status === 'FT' ? 'FINAL' : `${spanish ? 'LIVE' : 'LIVE'} · ${minute}'`}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: momentumRead.color, fontSize: 12, fontWeight: 900, letterSpacing: 1 }}>{momentumRead.team ? `${momentumRead.team.toUpperCase()} · ${momentumRead.label}` : momentumRead.label}</div>
              <div style={{ color: MUTED, fontSize: 10, marginTop: 3 }}>{momentumRead.detail}</div>
            </div>
            <div style={{ color: momentumRead.color, fontFamily: "'Bebas Neue', sans-serif", fontSize: 27, letterSpacing: 1 }}>{momentumRead.value}%</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 10, alignItems: 'end', margin: '0 0 7px' }}>
            <div style={{ textAlign: 'right', color: BLUE, fontSize: 17, fontWeight: 800 }}>{data.pressure?.home ?? 50}%</div>
            <div style={{ color: MUTED, fontSize: 9, letterSpacing: 1, paddingBottom: 4 }}>{spanish ? 'PRESIÓN ACTUAL' : 'LIVE PRESSURE'}</div>
            <div style={{ color: GOLD, fontSize: 17, fontWeight: 800 }}>{data.pressure?.away ?? 50}%</div>
          </div>
          <div aria-label={spanish ? 'Comparación de presión actual' : 'Current pressure comparison'} style={{ height: 9, borderRadius: 99, overflow: 'hidden', display: 'flex', background: '#091426', marginBottom: 22, boxShadow: 'inset 0 0 0 1px #1a2e4a' }}><div style={{ width: `${data.pressure?.home ?? 50}%`, background: `linear-gradient(90deg, #258dd1, ${BLUE})` }} /><div style={{ flex: 1, background: `linear-gradient(90deg, ${GOLD}, #dc7c00)` }} /></div>

          {hasDecisiveTimeline ? <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 6, color: MUTED, fontSize: 10, letterSpacing: 1 }}>
              <span>{spanish ? 'CAMBIOS DECISIVOS DEL PARTIDO' : 'DECISIVE MATCH CHANGES'}</span>
              <span>{spanish ? 'AZUL: LOCAL · ORO: VISITANTE' : 'BLUE: HOME · GOLD: AWAY'}</span>
            </div>
            <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
              <svg role="img" aria-label={spanish ? 'Curva de impacto de goles y expulsiones' : 'Goal and red-card impact curve'} viewBox={`0 0 ${chart.width} 214`} width="100%" style={{ display: 'block', minWidth: 520, maxHeight: 250 }}>
                <defs>
                  <linearGradient id="momentum-home" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={BLUE} stopOpacity=".48" /><stop offset="1" stopColor={BLUE} stopOpacity="0" /></linearGradient>
                  <linearGradient id="momentum-away" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={GOLD} stopOpacity="0" /><stop offset="1" stopColor={GOLD} stopOpacity=".38" /></linearGradient>
                </defs>
                <rect x={chart.left} y="26" width={chart.width - chart.left - chart.right} height="78" fill={`${BLUE}0d`} /><rect x={chart.left} y="104" width={chart.width - chart.left - chart.right} height="78" fill={`${GOLD}0d`} />
                {[26, 65, 104, 143, 182].map((y, index) => <line key={y} x1={chart.left} x2={chart.width - chart.right} y1={y} y2={y} stroke={index === 2 ? '#55708f' : '#1a2e4a'} strokeWidth={index === 2 ? 1.2 : 1} />)}
                {[0, 15, 30, 45, 60, 75, 90].filter(value => value <= axisEnd).map(value => <g key={value}><line x1={chart.x(value)} x2={chart.x(value)} y1={26} y2={182} stroke="#1a2e4a" strokeWidth="1" /><text x={chart.x(value)} y="202" fill="#6b8db5" fontSize="10" textAnchor="middle">{value}'</text></g>)}
                <line x1={chart.x(45)} x2={chart.x(45)} y1="26" y2="182" stroke="#6b8db5" strokeOpacity=".65" strokeDasharray="3 4" /><text x={chart.x(45)} y="20" fill="#6b8db5" fontSize="9" textAnchor="middle">HT</text>
                <text x={chart.left + 7} y="40" fill={BLUE} fontSize="10" fontWeight="700">{spanish ? 'VENTAJA LOCAL' : 'HOME EDGE'}</text><text x={chart.left + 7} y="175" fill={GOLD} fontSize="10" fontWeight="700">{spanish ? 'VENTAJA VISITANTE' : 'AWAY EDGE'}</text>
                <path d={chart.homeArea} fill="url(#momentum-home)" /><path d={chart.awayArea} fill="url(#momentum-away)" />
                <path d={chart.homeLine} fill="none" stroke={BLUE} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                <path d={chart.awayLine} fill="none" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                {chart.all.slice(1).map((point, index) => <circle key={`${point.minute}-${index}`} cx={chart.x(point.minute)} cy={chart.y(point.value)} r="3.5" fill={point.value >= 0 ? BLUE : GOLD} />)}
              </svg>
            </div>
            <p style={{ color: '#6b8db5', fontSize: 10, margin: '4px 0 20px', lineHeight: 1.6 }}>{spanish ? 'Solo aparece cuando un gol o una expulsión cambia de forma material el partido. La presión superior es la señal en directo.' : 'Shown only when a goal or red card materially changes the match. Live pressure is the current signal.'}</p>
          </> : <div style={{ border: `1px solid ${BORDER}`, borderRadius: 10, padding: '15px 16px', marginBottom: 20, background: '#09172a' }}>
            <div style={{ color: TEXT, fontWeight: 800, fontSize: 12 }}>{spanish ? 'Sin cambios decisivos todavía' : 'No decisive change yet'}</div>
            <div style={{ color: MUTED, fontSize: 11, marginTop: 5, lineHeight: 1.55 }}>{spanish ? 'Las amarillas y sustituciones se muestran abajo, pero no se hacen pasar por momentum. Usa la barra de presión y las estadísticas para leer el partido ahora.' : 'Yellow cards and substitutions appear below, but are not presented as momentum. Use the pressure bar and live stats to read the match now.'}</div>
          </div>}

          <div style={{ borderTop: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}`, padding: '12px 0', marginBottom: 18 }}>
            <div style={{ color: '#6b8db5', fontSize: 10, letterSpacing: 1, marginBottom: 10 }}>{spanish ? 'LÍNEA DE EVENTOS' : 'EVENT TIMELINE'}</div>
            {recentEvents.length ? <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 3 }}>{recentEvents.map((event, index) => {
              const color = event.team === 'home' ? BLUE : event.team === 'away' ? GOLD : MUTED
              const team = event.team === 'home' ? data.homeTeam : event.team === 'away' ? data.awayTeam : (spanish ? 'Partido' : 'Match')
              return <div key={`${event.minute}-${event.type}-${index}`} style={{ flex: '0 0 142px', border: `1px solid ${color}55`, borderRadius: 9, padding: '9px 10px', background: `${color}0d` }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, color, fontSize: 11, fontWeight: 800 }}><span>{event.icon} {event.minute}'</span><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{team}</span></div><div style={{ color: TEXT, fontSize: 10, marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{event.player ?? event.detail}</div><div style={{ color: MUTED, fontSize: 9, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{event.detail}</div></div>
            })}</div> : <div style={{ color: MUTED, fontSize: 11 }}>{spanish ? 'Sin eventos relevantes todavía.' : 'No relevant events yet.'}</div>}
          </div>

          <div style={{ border: `1px solid ${BORDER}`, borderRadius: 10, padding: 13 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 9, marginBottom: 12, color: MUTED, fontSize: 9, letterSpacing: .8 }}><span style={{ textAlign: 'right', color: BLUE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.homeTeam.toUpperCase()}</span><span>{spanish ? 'ESTADÍSTICAS' : 'STATS'}</span><span style={{ color: GOLD, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.awayTeam.toUpperCase()}</span></div>
            <div style={{ display: 'grid', gap: 13 }}>
              <PressureStat label={spanish ? 'Posesión' : 'Possession'} home={data.stats?.home.possession} away={data.stats?.away.possession} />
              <PressureStat label={spanish ? 'Tiros a puerta' : 'Shots on target'} home={data.stats?.home.shotsOn} away={data.stats?.away.shotsOn} />
              <PressureStat label={spanish ? 'Tiros totales' : 'Total shots'} home={data.stats?.home.shotsTotal} away={data.stats?.away.shotsTotal} />
              <PressureStat label={spanish ? 'Córners' : 'Corners'} home={data.stats?.home.corners} away={data.stats?.away.corners} />
            </div>
          </div>
          <div style={{ color: '#526b88', fontSize: 10, marginTop: 14 }}>{freshAt ? `${spanish ? 'Actualizado' : 'Updated'} ${freshAt}${data.cached ? ` · ${spanish ? 'resultado cacheado' : 'cached result'}` : ''}` : ''}</div>
        </div>
      )}
    </section>
  )
}
