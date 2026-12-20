// The ONE place the app imports the core from. Until `@rumu/core` lands this re-exports the
// contract's types; swapping in the real package is a one-line change here.
export type * from './core-contract';
