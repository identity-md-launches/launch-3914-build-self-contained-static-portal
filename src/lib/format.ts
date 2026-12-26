export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
export const count = (value: number) => value.toLocaleString("en-GB");
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
