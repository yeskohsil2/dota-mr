import { type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SpinnerGap, ArrowClockwise, ChatCircleText } from './icons'
import { api, tg } from './data'
export const ChatGate = ({ vault, children, skip = false }: { vault: string; children: ReactNode; skip?: boolean }) => {
  const {
    data,
    dataUpdatedAt: updated,
    isFetching,
    isError,
    refetch
  } = useQuery({
    queryKey: ['chat', vault],
    queryFn: async ({ signal }) => {
      const c = new AbortController()
      const stop = () => c.abort()
      signal.addEventListener('abort', stop)
      const tm = setTimeout(stop, 12000)
      try {
        return await api<{ found: boolean }>('chat', {}, c.signal)
      } finally {
        clearTimeout(tm)
        signal.removeEventListener('abort', stop)
      }
    },
    enabled: !skip,
    retry: false,
    gcTime: 0,
    refetchInterval: q => (q.state.data?.found ? 120000 : false),
    refetchOnWindowFocus: q => q.state.data?.found === true && Date.now() - q.state.dataUpdatedAt >= 120000,
    networkMode: 'always'
  })
  if (skip) return <>{children}</>
  if (isFetching && (!data?.found || Date.now() - updated >= 120000))
    return (
      <p className="row justify-center min-h-24" role="status" aria-busy="true">
        <SpinnerGap className="motion-safe:animate-spin" size={20} />
        Проверяем чат с @{vault}…
      </p>
    )
  if (!isError && data?.found) return <>{children}</>
  const url = 'https://t.me/' + vault
  return (
    <>
      <p role="status">
        {isError ? (
          'Не удалось проверить чат. Проверьте соединение и попробуйте ещё раз.'
        ) : (
          <>
            Отправьте любое сообщение в чат с <strong>@{vault}</strong> со своего аккаунта Telegram, затем вернитесь сюда.
          </>
        )}
      </p>
      {!isError && (
        <a
          className="btn"
          href={url}
          onClick={e => {
            if (tg.isVersionAtLeast('6.1')) {
              e.preventDefault()
              tg.openTelegramLink(url)
            }
          }}
        >
          <ChatCircleText size={19} />
          Открыть чат
        </a>
      )}
      <button className="btn alt" onClick={() => void refetch()} disabled={isFetching}>
        <ArrowClockwise size={18} />
        Проверить ещё раз
      </button>
    </>
  )
}
