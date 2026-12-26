import type { MouseEvent } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { paths } from './paths'

const topics = [
  'files',
  'storage',
  'deletion',
  'hosting',
  'sharing',
  'tracking',
  'changes',
] as const
/** Politikanın metni değişince bu tarih de değişir. */
const updated = '2026-12-26'

/** Başlığa götürür. Adres değişmez, geri tuşu önceki sayfaya döner. */
function openTopic(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  const heading = document.querySelector<HTMLElement>(event.currentTarget.hash)
  heading?.scrollIntoView()
  heading?.focus({ preventScroll: true })
}

export function PrivacyPage() {
  const { t, formatDate } = useI18n()
  return (
    <>
      <div className="page-title">
        <Link
          className="icon-button back-button"
          to={paths.datasets}
          aria-label={t('privacy.back')}
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </Link>
        <h1 className="page-heading section-enter" tabIndex={-1}>
          {t('privacy.title')}
        </h1>
      </div>
      <div className="detail-layout section-enter">
        <nav className="panel policy-nav" aria-labelledby="policy-contents">
          <h2 id="policy-contents">{t('privacy.contents')}</h2>
          <ul>
            {topics.map((topic) => (
              <li key={topic}>
                <a className="list-row" href={`#policy-${topic}`} onClick={openTopic}>
                  {t(`privacy.${topic}.title`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="panel policy">
          {topics.map((topic) => (
            <section key={topic} aria-labelledby={`policy-${topic}`}>
              <h2 id={`policy-${topic}`} tabIndex={-1}>
                {t(`privacy.${topic}.title`)}
              </h2>
              <p>{t(`privacy.${topic}.text`)}</p>
              {topic === 'hosting' ? (
                <p>
                  <a href="https://www.netlify.com/privacy/" target="_blank" rel="noreferrer">
                    {t('privacy.hosting.link')}
                  </a>
                </p>
              ) : null}
            </section>
          ))}
          <p className="policy-date">
            {t('privacy.updated', { date: formatDate(updated, 'day') })}
          </p>
        </article>
      </div>
    </>
  )
}
