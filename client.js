/**
 * Browser half of @local/dsh-titlebar-refresh-button.
 *
 * The Windows desktop preload mounts the "应用 / 编辑" caption menu in an open
 * shadow root without exposing a slot for extra commands. This component is
 * registered in the shell overlay slot but renders nothing there: it portals
 * one React-owned button into that menubar, immediately after the Edit button.
 *
 * Hand-written module-loader bundle: React and React DOM come from the browser
 * module table, so this package has no client build step.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-titlebar-refresh-button',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const { useEffect, useReducer, useRef, useState } = React
    const h = React.createElement

    const NS = 'titlebar-refresh-button'
    const MENU_HOST = '[data-windows-menu]'
    const MENU_BAR = '[role="menubar"]'
    const REFRESH_ATTR = 'data-dsh-titlebar-refresh'
    const inject = ['slots', 'locale']

    const DICT = {
      zh: {
        reload: '刷新',
        reloadHint: '重新加载当前页面；未保存的输入会丢失',
      },
      en: {
        reload: 'Refresh page',
        reloadHint: 'Reload the current page. Unsaved input will be lost.',
      },
    }

    // Mirrors the desktop caption-menu button rules, scoped to this one button.
    // The host's theme variables inherit through the shadow boundary.
    const BUTTON_CSS = `
button[${REFRESH_ATTR}]{height:28px;padding:0 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;cursor:default;-webkit-app-region:no-drag}
button[${REFRESH_ATTR}]:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
button[${REFRESH_ATTR}]:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
:host-context(html[data-input-modality='pointer']) button[${REFRESH_ATTR}]:focus-visible{outline-color:transparent}
`

    /**
     * Follow the preload-owned caption menu across initial mount, late mount
     * of the shell, and a replaced menubar. Returns null outside Windows Desktop.
     */
    function useWindowsMenuBar() {
      const [bar, setBar] = useState(null)

      useEffect(() => {
        let documentObserver
        let shadowObserver
        let watchedHost
        let stopped = false

        const locate = () => {
          const host = document.querySelector(MENU_HOST)
          if (host !== watchedHost) {
            shadowObserver?.disconnect()
            watchedHost = host
            if (host?.shadowRoot) {
              shadowObserver = new MutationObserver(update)
              shadowObserver.observe(host.shadowRoot, { childList: true })
            }
          }
          const next = host?.shadowRoot?.querySelector(MENU_BAR) ?? null
          setBar(current => (current === next ? current : next))
        }

        const update = () => {
          if (!stopped) locate()
        }

        documentObserver = new MutationObserver(update)
        locate()
        documentObserver.observe(document.documentElement, { childList: true, subtree: true })

        return () => {
          stopped = true
          documentObserver.disconnect()
          shadowObserver?.disconnect()
        }
      }, [])

      return bar
    }

    /**
     * The preload's roving focus cycles between its two buttons. Extend that
     * cycle to include the refresh button while this plugin is active, and
     * restore a native tab stop when the plugin unloads.
     */
    function useMenuKeyboard(bar) {
      useEffect(() => {
        if (bar === null) return undefined
        let ownsTabStop = false

        const items = () => Array.from(bar.children).filter(
          node => node.tagName === 'BUTTON' && node.getAttribute('role') === 'menuitem',
        )

        const onKeyDown = (event) => {
          const list = items()
          if (list.length < 2) return
          const current = event.target instanceof Element
            ? event.target.closest('button[role="menuitem"]')
            : null
          const index = list.indexOf(current)
          if (index < 0) return

          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

          event.preventDefault()
          event.stopImmediatePropagation()
          const step = event.key === 'ArrowRight' ? 1 : -1
          const next = list[(index + step + list.length) % list.length]
          for (const item of list) item.tabIndex = item === next ? 0 : -1
          ownsTabStop = next.hasAttribute(REFRESH_ATTR)
          next.focus()
        }

        bar.addEventListener('keydown', onKeyDown, true)
        return () => {
          bar.removeEventListener('keydown', onKeyDown, true)
          if (!ownsTabStop) return
          const firstNative = items().find(item => !item.hasAttribute(REFRESH_ATTR))
          if (firstNative !== undefined) firstNative.tabIndex = 0
          ownsTabStop = false
        }
      }, [bar])
    }

    function reloadPage() {
      window.location.reload()
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, DICT))
      const t = ctx.locale.bind(NS)

      function RefreshAction() {
        const [, rerender] = useReducer(count => count + 1, 0)
        const buttonRef = useRef(null)
        const bar = useWindowsMenuBar()

        useEffect(() => ctx.locale.subscribe(rerender), [])
        useMenuKeyboard(bar)

        // A native listener keeps activation working without relying on React's
        // synthetic event delegation crossing into the preload's shadow root.
        useEffect(() => {
          const button = buttonRef.current
          if (button === null) return undefined
          button.addEventListener('click', reloadPage)
          return () => button.removeEventListener('click', reloadPage)
        }, [bar])

        if (bar === null) return null
        const label = t('reload')
        return createPortal(
          h(
            React.Fragment,
            null,
            h('style', { key: 'style' }, BUTTON_CSS),
            h(
              'button',
              {
                key: 'button',
                ref: buttonRef,
                type: 'button',
                role: 'menuitem',
                tabIndex: -1,
                title: t('reloadHint'),
                'aria-label': label,
                [REFRESH_ATTR]: '',
              },
              label,
            ),
          ),
          bar,
        )
      }

      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register(
          {
            name: 'shell.overlay',
            id: 'titlebar-refresh-button',
            order: 100,
          },
          RefreshAction,
        ),
      )
    }

    return { inject, apply }
  },
})
