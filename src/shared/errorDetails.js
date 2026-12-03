/**
 * Compact, log-safe summary of an error. Logging a raw axios error dumps the
 * whole request (headers with the Meta token included) and response, which
 * makes logs huge and leaks credentials; this keeps only what helps debugging.
 * @param {unknown} error
 * @returns {{ message: string, status?: number, code?: string|number, meta?: object }}
 */
export const errorDetails = (error) => {
    const metaError = error?.response?.data?.error;
    return {
        message: error?.message ?? String(error),
        ...(error?.response?.status ? { status: error.response.status } : {}),
        ...(error?.code ? { code: error.code } : {}),
        ...(metaError
            ? { meta: { code: metaError.code, subcode: metaError.error_subcode, message: metaError.message, details: metaError.error_data?.details } }
            : {}),
    };
};

/** One-line description of an error for log messages. */
export const describeError = (error) => {
    const d = errorDetails(error);
    const meta = d.meta ? ` | Meta ${d.meta.code}: ${d.meta.details || d.meta.message}` : "";
    return `${d.status ? `HTTP ${d.status} ` : ""}${d.message}${meta}`;
};
