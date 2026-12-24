import { useState, useCallback, useEffect, useRef } from "react";
import { connectWhatsappRobot, checkWhatsappStatus } from "@/api/functions";
import { toast } from "sonner";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { useVisibilityPolling } from "@/hooks/useVisibilityPolling";

// Com a janela do QR aberta, o app confere sozinho: a pessoa está com o celular na mão, não no botão (24/12/2026).
const CONFERE_A_CADA_MS = 6000;
const CONFERE_POR_MS = 4 * 60 * 1000;
// O código vale uns 2,5 min. Logo que nasce, a conferência ainda pode dizer "desconectado": só depois disto é "venceu".
const CODIGO_NOVO_MS = 30 * 1000;

/**
 * Status da conferência (n8n `brmZAsAykq6hSMpL`, action check_status → {status, connected, loggedIn}).
 * `connected` sozinho é só o socket aberto: com o QR na tela esperando leitura ele já vem true e o
 * loggedIn false (status "connecting"). Antes disso o app mostrava "Conectado" e, 2,5 min depois, o QR
 * vencia e voltava a "desconectado" (Osasco, 01/12/2026). Conectado = logado de verdade.
 */
export function statusDaConferencia(data) {
  if (!data) return 'disconnected';
  if (data.status === 'open' || data.status === 'connected') return 'connected';
  if (data.connected === true && data.loggedIn === true) return 'connected';
  if (data.status === 'connecting' || data.status === 'pending' || data.status === 'pending_qr' || data.qrCode || data.qr_code) return 'pending_qr';
  return 'disconnected';
}

/**
 * Validates that required vendor wizard fields are filled before allowing WhatsApp connection.
 * Returns an array of missing field labels (empty = all valid).
 */
function validateVendorConfig(config) {
  const missing = [];

  if (!config.franchise_name?.trim()) {
    missing.push('Nome da unidade');
  }
  if (!config.unit_address?.trim()) {
    missing.push('Endereço');
  }
  if (!config.working_days?.trim()) {
    missing.push('Dias de funcionamento');
  }
  if (!config.opening_hours?.trim()) {
    missing.push('Horário de funcionamento');
  }

  // Must have at least one sales channel (delivery or pickup)
  const hasDelivery = config.has_delivery ?? false;
  const hasPickup = config.has_pickup ?? false;
  if (!hasDelivery && !hasPickup) {
    missing.push('Forma de operação (entrega ou retirada)');
  }

  // If delivery is enabled, must have payment methods for delivery
  if (hasDelivery && (!config.payment_delivery || !Array.isArray(config.payment_delivery) || config.payment_delivery.length === 0)) {
    missing.push('Formas de pagamento (entrega)');
  }

  // If pickup is enabled, must have payment methods for pickup
  if (hasPickup && (!config.payment_pickup || !Array.isArray(config.payment_pickup) || config.payment_pickup.length === 0)) {
    missing.push('Formas de pagamento (retirada)');
  }

  return missing;
}

export default function useWhatsAppConnection({ currentUser, updateConfigurationStatus }) {
  const [isConnectingWhatsApp, setIsConnectingWhatsApp] = useState(false);
  const [selectedConfigForWhatsApp, setSelectedConfigForWhatsApp] = useState(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [checkingStatusFor, setCheckingStatusFor] = useState(null);
  const [modalData, setModalData] = useState(null);

  const showWhatsAppModal = !!modalData;

  const handleConnectWhatsApp = useCallback(async (config) => {
    if (!config || !config.franchise_evolution_instance_id) {
      toast.error('Configuração inválida. Por favor, recarregue a página e tente novamente.');
      return;
    }
    if (!currentUser) {
      toast.error('Usuário não identificado. Por favor, faça login novamente.');
      return;
    }

    // Validate vendor wizard fields before connecting
    const missingFields = validateVendorConfig(config);
    if (missingFields.length > 0) {
      toast.error(
        `Antes de conectar o WhatsApp, preencha aqui no Meu robô: ${missingFields.join(', ')}.`,
        { duration: 8000 }
      );
      return;
    }

    setIsConnectingWhatsApp(true);
    setSelectedConfigForWhatsApp(config); // "Gerar outro" mantém a janela aberta enquanto o código novo não chega
    try {
      const response = await connectWhatsappRobot({ instanceName: config.franchise_evolution_instance_id });
      const data = response.data || response;
      if (data.status === 'connected' || data.connected === true) {
        updateConfigurationStatus(config.id, {
          whatsapp_status: 'connected',
          whatsapp_instance_id: data.instanceId || data.instance_id || config.whatsapp_instance_id || '',
          whatsapp_qr_code: null
        });
        setModalData((m) => (m ? { ...m, status: 'connected' } : m));
        toast.success('Este WhatsApp já está conectado.');
      } else if (data.qrCode || data.qr_code || data.qrcode) {
        const qrCodeValue = data.qrCode || data.qr_code || data.qrcode;
        if (qrCodeValue && typeof qrCodeValue === 'string' && qrCodeValue.trim().length > 0) {
          updateConfigurationStatus(config.id, {
            whatsapp_status: 'pending_qr',
            whatsapp_instance_id: data.instanceId || data.instance_id || config.whatsapp_instance_id || '',
            whatsapp_qr_code: qrCodeValue
          });
          setModalData({
            qrCode: qrCodeValue,
            status: 'pending_qr',
            instanceId: data.instanceId || data.instance_id || config.whatsapp_instance_id || '',
            geradoEm: Date.now(),
          });
        } else {
          throw new Error('QR Code recebido é inválido ou vazio');
        }
      } else {
        throw new Error('Resposta inesperada do sistema de WhatsApp. Tente novamente.');
      }
    } catch (error) {
      console.error("Erro detalhado ao conectar WhatsApp:", error);
      const isTimeout = error.name === 'AbortError' || error.message?.includes('abort');
      if (isTimeout) {
        toast.error("O QR Code demorou para ser gerado. Tente novamente em alguns segundos.", { duration: 6000 });
      } else if (error.response?.status === 403) {
        toast.error("Você não tem permissão para conectar o WhatsApp desta franquia.");
      } else {
        toast.error(safeErrorMessage(error, "Falha ao conectar. Tente novamente."));
      }
      setModalData((m) => (m ? { ...m, status: 'venceu' } : m));
    } finally {
      setIsConnectingWhatsApp(false);
    }
  }, [currentUser, updateConfigurationStatus]);

  // O que a janela mostra depois de uma conferência. "Desconectado" com o código recém-gerado ainda é "esperando leitura".
  const guardarConferencia = useCallback((config, newStatus) => {
    setModalData((m) => {
      if (!m) return m;
      if (newStatus === 'disconnected') return Date.now() - (m.geradoEm || 0) < CODIGO_NOVO_MS ? m : { ...m, status: 'venceu' };
      return { ...m, status: newStatus };
    });
    updateConfigurationStatus(config.id, { whatsapp_status: newStatus });
  }, [updateConfigurationStatus]);

  const conferindoRef = useRef(false);
  const conferirCalado = useCallback(async () => {
    if (!selectedConfigForWhatsApp || conferindoRef.current) return;
    conferindoRef.current = true;
    try {
      const data = await checkWhatsappStatus({ instanceName: selectedConfigForWhatsApp.franchise_evolution_instance_id });
      guardarConferencia(selectedConfigForWhatsApp, statusDaConferencia(data));
    } catch { /* tenta de novo na próxima volta */ } finally {
      conferindoRef.current = false;
    }
  }, [selectedConfigForWhatsApp, guardarConferencia]);

  const geradoEm = modalData?.geradoEm;
  const [desistiu, setDesistiu] = useState(false);
  useEffect(() => {
    setDesistiu(false);
    if (!geradoEm) return undefined;
    const t = setTimeout(() => setDesistiu(true), CONFERE_POR_MS);
    return () => clearTimeout(t);
  }, [geradoEm]);
  useVisibilityPolling(conferirCalado, CONFERE_A_CADA_MS, showWhatsAppModal && modalData?.status === 'pending_qr' && !desistiu);

  const handleCheckWhatsAppStatus = useCallback(async () => {
    if (!selectedConfigForWhatsApp) return;
    setIsCheckingStatus(true);
    try {
      const data = await checkWhatsappStatus({ instanceName: selectedConfigForWhatsApp.franchise_evolution_instance_id });
      const newStatus = statusDaConferencia(data);
      guardarConferencia(selectedConfigForWhatsApp, newStatus);
      if (newStatus === 'pending_qr') toast.info("Ainda não conectou. Confira se o celular leu o código.");
    } catch (error) {
      console.error("Erro ao verificar status:", error);
      toast.error(error.response?.status === 403 || error.response?.status === 401
        ? "Você não tem permissão para verificar o status do WhatsApp desta franquia."
        : "Não consegui conferir agora. Tente de novo."
      );
    }
    setIsCheckingStatus(false);
  }, [selectedConfigForWhatsApp, guardarConferencia]);

  const handleCloseModalAndCheckStatus = useCallback(() => {
    setModalData(null);
    setSelectedConfigForWhatsApp(null);
  }, []);

  const handleCheckStatusFromBadge = useCallback(async (config) => {
    if (checkingStatusFor === config.id) return;
    setCheckingStatusFor(config.id);
    try {
      const data = await checkWhatsappStatus({ instanceName: config.franchise_evolution_instance_id });
      const newStatus = statusDaConferencia(data);
      updateConfigurationStatus(config.id, { whatsapp_status: newStatus });
    } catch (error) {
      console.error("Erro ao verificar status do badge:", error);
      toast.error(error.response?.status === 403 || error.response?.status === 401
        ? "Você não tem permissão para verificar o status do WhatsApp desta franquia."
        : "Não consegui conferir o WhatsApp agora. Tente de novo."
      );
    }
    setCheckingStatusFor(null);
  }, [checkingStatusFor, updateConfigurationStatus]);

  return {
    isConnectingWhatsApp,
    showWhatsAppModal,
    isCheckingStatus,
    checkingStatusFor,
    modalData,
    handleConnectWhatsApp,
    handleCheckWhatsAppStatus,
    handleCloseModalAndCheckStatus,
    handleCheckStatusFromBadge,
  };
}
