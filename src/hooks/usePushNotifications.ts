import { useCallback, useEffect, useRef, useState } from "react";
import { db, doc, setDoc, arrayUnion, isMessagingSupported, VAPID_KEY } from "../lib/firebase";
import {
  currentDeviceToken,
  readDeviceChoice,
  removeDeviceToken,
  writeDeviceChoice,
} from "../lib/pushDevice";

// browserPermission = o que o navegador reporta (default/granted/denied) —
// uma vez concedida ou negada, só o próprio usuário consegue mudar isso
// nas configurações do navegador, nunca via código.
//
// O estado do push agora é POR APARELHO (lib/pushDevice.ts):
// - o navegador só pergunta a permissão quando a pessoa toca em "Ativar"
//   (antes o app pedia sozinho na primeira abertura, sem toque — o Chrome
//   esconde esse pedido e o Safari recusa);
// - "Desativar" tira só o token deste aparelho; os outros continuam;
// - "ativado" significa que ESTE aparelho está na lista da conta.
//
// Contas que desativaram na versão antiga (que apagava todos os tokens)
// têm pushDisabledByUser = true: continuam desativadas em todos os
// aparelhos até a pessoa reativar em algum deles.
export type PushStatus = "unsupported" | "loading" | "default" | "denied" | "enabled" | "disabled";

type DeviceState = "checking" | "on" | "off" | "idle";

export function usePushNotifications(uid: string | null, userData?: Record<string, any>) {
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported" | "loading">(
    "loading",
  );
  const [device, setDevice] = useState<{ state: DeviceState; token?: string }>({ state: "checking" });
  // Já estava desativado ao abrir o app (para o lembrete no topo — não
  // aparece logo depois de a pessoa tocar em "Desativar").
  const [offAtOpen, setOffAtOpen] = useState(false);
  // Estado da conta vem do documento do usuário (já em tempo real no
  // useAuth) — sem leitura extra do banco.
  const tokens: string[] = Array.isArray(userData?.fcmTokens) ? userData!.fcmTokens : [];
  const legacyOff = userData?.pushDisabledByUser === true;
  const tokensRef = useRef<string[]>(tokens);
  tokensRef.current = tokens;
  const legacyOffRef = useRef(legacyOff);
  legacyOffRef.current = legacyOff;
  const checkedFor = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    isMessagingSupported().then((supported) => {
      if (cancelled) return;
      if (!supported || typeof Notification === "undefined" || !VAPID_KEY) {
        setBrowserPermission("unsupported");
        return;
      }
      setBrowserPermission(Notification.permission);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // A cada abertura, com a permissão já concedida: descobre se ESTE
  // aparelho está ativado e renova o token se ele mudou (o token do FCM
  // pode mudar, e um token velho no banco faz o push não chegar).
  useEffect(() => {
    if (!uid || browserPermission !== "granted") return;
    if (checkedFor.current === uid) return;
    checkedFor.current = uid;
    const choice = readDeviceChoice(uid);
    if (choice?.state === "off" || (!choice && legacyOffRef.current)) {
      setDevice({ state: "off" });
      setOffAtOpen(true);
      return;
    }
    setDevice({ state: "checking" });
    (async () => {
      try {
        const token = await currentDeviceToken();
        if (!token) {
          setDevice({ state: "idle" });
          return;
        }
        if (tokensRef.current.includes(token)) {
          writeDeviceChoice(uid, { state: "on", token });
          setDevice({ state: "on", token });
          return;
        }
        if (choice?.state === "on") {
          // Token renovado (ou tirado da conta no último "Sair"): volta para a lista.
          await setDoc(doc(db, "users", uid), { fcmTokens: arrayUnion(token) }, { merge: true });
          writeDeviceChoice(uid, { state: "on", token });
          setDevice({ state: "on", token });
          return;
        }
        // Permissão concedida, mas a pessoa nunca ativou nesta conta, neste aparelho.
        setDevice({ state: "idle", token });
      } catch {
        // Sem rede agora: mostra a última escolha conhecida; tenta de novo na próxima abertura.
        setDevice({ state: choice?.state === "on" ? "on" : "idle", token: choice?.token });
      }
    })();
  }, [uid, browserPermission]);

  const status: PushStatus =
    browserPermission === "loading"
      ? "loading"
      : browserPermission === "unsupported"
        ? "unsupported"
        : browserPermission === "denied"
          ? "denied"
          : browserPermission === "default"
            ? "default"
            : device.state === "checking"
              ? "loading"
              : device.state === "on"
                ? "enabled"
                : "disabled";

  // Chamado SÓ pelo toque em "Ativar"/"Reativar": o pedido de permissão
  // do navegador precisa vir de um gesto da pessoa.
  const enable = useCallback(async () => {
    if (!uid) return { ok: false, reason: "not_logged_in" as const };
    if (typeof Notification === "undefined") return { ok: false, reason: "unsupported" as const };
    if (!VAPID_KEY) return { ok: false, reason: "missing_vapid_key" as const };

    // Primeira coisa depois do toque: o Safari só aceita o pedido de
    // permissão enquanto o gesto ainda está "fresco" (nada de await antes).
    const permission = await Notification.requestPermission();
    setBrowserPermission(permission);
    if (permission !== "granted") return { ok: false, reason: "denied" as const };
    if (!(await isMessagingSupported())) return { ok: false, reason: "unsupported" as const };

    try {
      const token = await currentDeviceToken(15000);
      if (!token) return { ok: false, reason: "no_token" as const };
      // arrayUnion: acrescenta sem apagar o token de outro aparelho.
      await setDoc(
        doc(db, "users", uid),
        { fcmTokens: arrayUnion(token), pushDisabledByUser: false },
        { merge: true },
      );
      writeDeviceChoice(uid, { state: "on", token });
      checkedFor.current = uid;
      setDevice({ state: "on", token });
      setOffAtOpen(false);
      return { ok: true as const };
    } catch (err: any) {
      return { ok: false, reason: "error" as const, error: String(err?.message || err) };
    }
  }, [uid]);

  // Desativa SÓ neste aparelho: tira o token dele da conta e cancela a
  // inscrição no FCM. Os outros aparelhos da conta continuam recebendo.
  const disable = useCallback(async () => {
    if (!uid) return { ok: false as const };
    try {
      await removeDeviceToken(uid, device.token ?? readDeviceChoice(uid)?.token, true);
      writeDeviceChoice(uid, { state: "off" });
      setDevice({ state: "off" });
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  }, [uid, device.token]);

  // "Desativou de propósito" (neste aparelho, ou na conta pela versão antiga).
  const legacyHere = legacyOff && !readChoiceSafe(uid);
  const disabledByUser = status !== "enabled" && (device.state === "off" || legacyHere);
  // Lembrete no topo: só se já estava desativado quando o app abriu.
  const remindDisabled =
    status !== "enabled" && (offAtOpen || (browserPermission === "default" && legacyHere));

  return { status, disabledByUser, remindDisabled, enable, disable };
}

function readChoiceSafe(uid: string | null) {
  return uid ? readDeviceChoice(uid) : null;
}
