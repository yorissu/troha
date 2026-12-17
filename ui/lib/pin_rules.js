
/** What a PIN may be (the core checks the same: core/src/vault.rs). */
export const pinRules = {
	minLength: 4,
	maxLength: 8,
	/** 0000 can't be set (tried when unlocking, it gets a "nice try"). */
	allowed: (pin) => /^\d{4,8}$/.test(pin) && pin !== '0000',
};
