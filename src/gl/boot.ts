// Entry point of the lazy WebGL stage chunk. Fetched only when detect.ts says the stage will run;
// nothing under src/gl is imported by the initial bundle.
export { default as Stage } from "./Stage";
