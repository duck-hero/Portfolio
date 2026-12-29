import Lenis from 'lenis'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { about, jobs, person, posts, projects, skills } from './content'
import { lite } from './lib/device'
import { measure, page, pinned, reduced, SECTIONS } from './lib/page'

const NAV = [['About', 'about'], ['Work', 'work'], ['Skills', 'skills'], ['Writing', 'writing'], ['Contact', 'contact']] as const

/** The 3D part arrives on its own, after the page can already be read. No WebGL or data saving on: the page is complete without it. */
function Stage() {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let stop: (() => void) | undefined, gone = false
    const saving = lite && (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    const painted = new Promise((r) => requestAnimationFrame(() => setTimeout(r))) // words first, then the heavy part
    const go = saving ? Promise.reject() : painted.then(() => import('./three/stage')).then((m) => { if (!gone) return m.start(host.current!) })
    go.then((end) => { if (gone) end?.(); else stop = end }).catch(() => document.documentElement.classList.add('duck-ready', 'duck-landed', 'no-duck'))
    return () => { gone = true; stop?.() }
  }, [])
  return <div className="stage" aria-hidden="true" ref={host} />
}

const Ext = ({ href, className, children }: { href: string; className?: string; children: ReactNode }) => (
  <a href={href} className={className} target="_blank" rel="noreferrer">{children}</a>
)

function usePage() {
  const [current, setCurrent] = useState(0)
  useEffect(() => {
    const lenis = reduced ? null : new Lenis({ lerp: 0.11, anchors: true, autoRaf: true })
    let last = scrollY, idx = -1
    const onScroll = () => {
      const y = (page.y = scrollY), html = document.documentElement
      if (Math.abs(y - last) > 4) { html.classList.toggle('nav-away', y > last && y > innerHeight * 0.4); last = y }
      let now = 'hero'; for (const id of SECTIONS) if (page.box[id].top <= y + 40) now = id
      html.dataset.section = now
      const n = Math.min(projects.length - 1, Math.floor(pinned('work') * projects.length)); if (n !== idx) { idx = n; setCurrent(n) }
    }
    const re = () => { measure(); onScroll() }
    // a phone also reports a resize whenever its address bar slides away; only a new width changes the layout
    const resized = () => { if (!lite || document.documentElement.clientWidth !== page.vw) re() }
    re(); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', resized)
    const ro = new ResizeObserver(re); ro.observe(document.getElementById('page')!); document.fonts.ready.then(re)
    // reveal text as it enters
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -12% 0px' })
    document.querySelectorAll('.rise').forEach((el) => io.observe(el))
    return () => { lenis?.destroy(); removeEventListener('scroll', onScroll); removeEventListener('resize', resized); ro.disconnect(); io.disconnect() }
  }, [])
  return current
}

function Work({ current }: { current: number }) {
  const jump = (i: number) => { const b = page.box.work; scrollTo({ top: b.top + ((i + 0.5) / projects.length) * (b.h - page.vh), behavior: reduced ? 'auto' : 'smooth' }) }
  return (
    <section id="work" className="work">
      <div className="bg" />
      <div className="pin">
        <h2 className="label">Selected work</h2>
        <div className="projects">
          {projects.map((p, i) => (
            <article key={p.name} className={i === current ? 'on' : i < current ? 'past' : 'next'} aria-hidden={i !== current} inert={i !== current}>
              <p className="kind">{p.kind}</p>
              <h3>{p.name}</h3>
              <p className="body">{p.body}</p>
              <p className="stack">{p.stack.join(', ')}</p>
              <div className="row">{p.links.map((l, n) => <Ext key={l.href} href={l.href} className={n ? 'btn line' : 'btn'}>{l.label}</Ext>)}</div>
            </article>
          ))}
        </div>
        <div className="picker">
          {projects.map((p, i) => <button key={p.name} onClick={() => jump(i)} aria-current={i === current}><span>{p.name}</span></button>)}
        </div>
      </div>
    </section>
  )
}

export default function App() {
  const current = usePage()
  return (
    <>
      <header className="nav">
        <a href="#hero" className="me">{person.fullName}</a>
        <nav aria-label="Sections">{NAV.map(([t, id]) => <a key={id} href={`#${id}`}>{t}</a>)}</nav>
      </header>
      <Stage />
      <div className="cover" aria-hidden="true" />
      <main id="page">
        <section id="hero" className="hero">
          <div className="bg" />
          <div className="poster" aria-hidden="true" />
          <h1 aria-label={person.fullName}><span>{person.first}</span><span>{person.last}</span></h1>
          <div className="foot">
            <div><p className="role">{person.role}</p><p className="intro">{person.intro}</p></div>
            <div className="row"><a href="#work" className="btn">See the work</a>{person.cvUrl ? <Ext href={person.cvUrl} className="btn line">Read my CV</Ext> : <a href="#contact" className="btn line">Get in touch</a>}</div>
          </div>
        </section>

        <section id="about" className="about">
          <div className="bg" />
          <div className="col">
            <div className="lead">
              <h2 className="rise">{about.title}</h2>
              {about.body.map((t) => <p key={t} className="rise">{t}</p>)}
            </div>
            {jobs.map((j) => (
              <article key={j.company} className="job">
                <p className="when rise">{j.period}</p>
                <h3 className="rise">{j.company}</h3>
                <p className="role rise">{j.role}</p>
                {j.stat && <dl className="stats rise">{j.stat.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>}
                <ul>{j.points.map((p) => <li key={p} className="rise">{p}</li>)}</ul>
              </article>
            ))}
          </div>
        </section>

        <Work current={current} />

        <section id="skills" className="skills">
          <div className="bg" />
          <div className="col">
            <h2 className="rise">Tools I reach for</h2>
            <dl>{skills.map((s) => <div key={s.group} className="rise"><dt>{s.group}</dt><dd>{s.items.join(', ')}</dd></div>)}</dl>
            <p className="hint">Go on, push the blocks around.</p>
          </div>
        </section>

        <section id="writing" className="writing">
          <div className="bg" />
          <div className="col">
            <h2 className="rise">Things I wrote down</h2>
            <ul>{posts.map((p) => <li key={p.href} className="rise"><Ext href={p.href}><h3>{p.title}</h3><p>{p.body}</p></Ext></li>)}</ul>
            <p className="rise more">Posts are in Vietnamese. <Ext href={person.blogUrl}>Read the whole blog</Ext></p>
          </div>
        </section>

        <section id="dive" className="dive" aria-hidden="true">
          <div className="bg" />
          <div className="pin"><p><span>Look</span><span>closer</span></p></div>
        </section>

        <section id="contact" className="contact">
          <div className="bg" />
          <div className="col">
            <h2 className="rise">Got something to build?</h2>
            <a className="mail rise" href={`mailto:${person.email}`}>{person.email}</a>
            <ul className="row rise">{person.links.map((l) => <li key={l.href}><Ext href={l.href} className="btn line">{l.label}</Ext></li>)}{person.cvUrl && <li><Ext href={person.cvUrl} className="btn">Read my CV</Ext></li>}</ul>
          </div>
        </section>
      </main>
    </>
  )
}
