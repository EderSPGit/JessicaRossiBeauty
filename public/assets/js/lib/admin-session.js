// Who is signed in on this browser, as the admin page needs to tell. A browser keeps ONE sign-in per site address, shared by every tab:
// the My card page and the admin page cannot both be signed in. The admin page signs out strangers, but it must never sign out a client
// who is looking at My card in another tab (the two tabs would sign each other out within seconds): it shows its login form and leaves
// that session alone.
import { HIDDEN_DOMAIN } from "./client-login.js";

/** True for a client's My card sign-in (the hidden address made from her phone number). */
export const isClientSession = (user) => Boolean(user?.email) && String(user.email).toLowerCase().endsWith(`@${HIDDEN_DOMAIN}`);
