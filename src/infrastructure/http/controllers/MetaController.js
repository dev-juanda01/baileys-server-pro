import SessionService from "../../../domain/services/SessionService.js";
import logger from "../../../shared/logger.js";
import { errorDetails } from "../../../shared/errorDetails.js";

export class MetaController {
    verify = (req, res) => {
        const mode = req.query["hub.mode"];
        const token = req.query["hub.verify_token"];
        const challenge = req.query["hub.challenge"];
        const MY_VERIFY_TOKEN =
            process.env.META_VERIFY_TOKEN || "baileys_pro_verify_token";

        if (mode === "subscribe" && token === MY_VERIFY_TOKEN)
            res.status(200).send(challenge);
        else res.sendStatus(403);
    };

    handleIncoming = async (req, res) => {
        res.sendStatus(200);
        const body = req.body;

        try {
            if (body.object === "whatsapp_business_account") {
                for (const entry of body.entry) {
                    for (const change of entry.changes) {

                        // Mensajes entrantes de usuarios
                        // Mensajes entrantes de usuarios (Meta puede agrupar varios en un aviso)
                        if (change.value.messages) {
                            const phoneId = change.value.metadata.phone_number_id;
                            const session = this.findSessionByPhoneId(phoneId);

                            if (session && session.constructor.name === "MetaProvider") {
                                for (const message of change.value.messages) {
                                    if (change.value.contacts) {
                                        message.contacts = change.value.contacts;
                                    }
                                    session.onMessageReceived(message);
                                }
                            }
                        }

                        // Meta accepts a send and reports a failed delivery only here, later.
                        if (change.value.statuses) {
                            for (const failure of MetaController.failedStatuses(change.value)) {
                                logger.warn(
                                    { failure },
                                    `[Meta] Entrega fallida a ${failure.recipient}: ${failure.errors.map((e) => `${e.code} ${e.title}`).join(" · ")}`
                                );
                            }
                        }

                        // Cambios de estado de templates HSM
                        if (change.field === "message_template_status_update") {
                            const session = this.findSessionByAccountId(entry.id);
                            if (session) {
                                session.onTemplateStatusUpdate(change.value);
                            } else {
                                logger.warn(
                                    `[MetaWebhook] template_status_update sin sesión para accountId: ${entry.id}`
                                );
                            }
                        }
                    }
                }
            }
        } catch (error) {
            logger.error({ error: errorDetails(error) }, "Error Meta Webhook");
        }
    };

    /**
     * Failed delivery statuses of a webhook change, reduced to what explains the
     * failure. Delivered/read statuses are skipped: they are the normal path.
     * @param {object} value - change.value of the Meta webhook.
     * @returns {Array<{message_id: string, recipient: string, phone_number_id: ?string, errors: Array<object>}>}
     */
    static failedStatuses(value) {
        return (value?.statuses ?? [])
            .filter((status) => status.status === "failed")
            .map((status) => ({
                message_id: status.id,
                recipient: status.recipient_id || status.recipient_user_id || status.recipient?.user_id || "desconocido",
                phone_number_id: value.metadata?.phone_number_id ?? null,
                errors: (status.errors ?? []).map((error) => ({
                    code: error.code,
                    title: error.title,
                    message: error.message,
                    details: error.error_data?.details,
                })),
            }));
    }

    /**
     * Busca la sesión activa cuyo metaConfig.accountId coincide con el WABA ID del evento.
     * @param {string} accountId  entry.id del payload de Meta (WABA ID).
     */
    findSessionByAccountId(accountId) {
        for (const session of SessionService.sessions.values()) {
            if (session.config?.accountId === accountId) return session;
        }
        return null;
    }

    findSessionByPhoneId(phoneId) {
        for (const session of SessionService.sessions.values()) {
            // Buscar en MetaProvider
            if (session.config && session.config.phoneId === phoneId)
                return session;
            // Buscar en BaileysProvider (si tiene config híbrida)
            if (session.metaConfig && session.metaConfig.phoneId === phoneId)
                return session;
        }
        return null;
    }
}

export default new MetaController();
