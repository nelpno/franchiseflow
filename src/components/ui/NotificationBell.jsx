import React, { useState, useEffect, useRef } from 'react';
import { useNotifications } from "@/hooks/useNotifications";
import MaterialIcon from '@/components/ui/MaterialIcon';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

const TYPE_STYLES = {
  info: 'bg-surface-2 text-ink-2',
  success: 'bg-ok-soft text-ok-ink',
  warning: 'bg-warn-soft text-warn-ink',
  alert: 'bg-err-soft text-err',
};

export default function NotificationBell({ size = 20 }) {
  // A busca e o timer vivem no store, nao aqui: o Layout monta DOIS sinos ao mesmo tempo
  // (topo desktop + topo mobile) e o AdminDashboard monta um terceiro. Cada um tinha o seu
  // proprio fetch de 2 em 2 minutos — eram 2 requisicoes identicas por carregamento de pagina.
  const { notifications, unreadCount, marcarComoLida, marcarTodasComoLidas } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    const fecharNoEsc = (e) => { if (e.key === 'Escape') setIsOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', fecharNoEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', fecharNoEsc);
    };
  }, []);

  const handleClick = async (notification) => {
    if (!notification.read) {
      try {
        await marcarComoLida(notification.id);
      } catch (e) {
        console.warn('Falha ao marcar notificação como lida:', e);
        toast.error('Não foi possível marcar como lida');
      }
    }
    if (notification.link) {
      setIsOpen(false);
      navigate(notification.link);
    }
  };

  const markAllRead = async () => {
    try {
      await marcarTodasComoLidas();
    } catch (e) {
      console.warn('Falha ao marcar notificações como lidas:', e);
      toast.error('Não foi possível marcar como lida');
    }
  };

  return (
    // No celular o painel se mede pelo cabeçalho (o sino não fica na ponta: preso a ele, cortava 35 px à esquerda).
    <div className="md:relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={unreadCount > 0 ? `Notificações, ${unreadCount} por ler` : "Notificações"}
        className="relative flex h-11 w-11 touch-manipulation items-center justify-center rounded-xl text-ink-2 transition-colors active:bg-surface-2 md:hover:bg-surface-2 md:hover:text-brand"
      >
        <MaterialIcon icon="notifications" size={size} />
        {unreadCount > 0 && (
          <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold leading-none text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div role="dialog" aria-label="Notificações" className="absolute inset-x-3 top-full mt-2 max-h-[70vh] md:left-auto md:right-0 md:w-[22rem] bg-white rounded-2xl shadow-xl border border-ink-shadow/10 overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-ink-shadow/5">
            <h3 className="font-semibold text-sm text-ink">Notificações</h3>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="-my-2 min-h-11 text-sm font-semibold text-brand-dark hover:underline"
              >
                Marcar todas como lidas
              </button>
            )}
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-ink-3">
                <MaterialIcon icon="notifications_none" size={32} />
                <p className="text-sm mt-2">Nenhuma notificação</p>
              </div>
            ) : (
              notifications.map(n => (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className={`w-full text-left px-4 py-3 flex gap-3 items-start hover:bg-surface transition-colors border-b border-ink-shadow/5 last:border-b-0 ${!n.read ? 'bg-brand-soft/50' : ''}`}
                >
                  <div className={`p-1.5 rounded-lg shrink-0 ${TYPE_STYLES[n.type] || TYPE_STYLES.info}`}>
                    <MaterialIcon icon={n.icon || 'notifications'} size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm ${!n.read ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                      {n.title}
                    </p>
                    {/* inteiro: em duas linhas, o "o que fazer" do fim nunca aparecia (25/12/2026) */}
                    <p className="mt-0.5 break-words text-sm text-ink-2">{n.message}</p>
                    {/* ink-3 solido: ink-2 com opacidade fica ~2:1 de contraste, abaixo do AA. */}
                    <p className="mt-1 text-xs text-ink-3">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: ptBR })}
                    </p>
                  </div>
                  {!n.read && (
                    <div className="w-2 h-2 rounded-full bg-brand shrink-0 mt-2" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
