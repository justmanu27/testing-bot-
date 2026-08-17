import yargs = require("yargs/yargs");

interface Arguments {
  [x: string]: unknown;
  analyze: boolean;
  open: string | undefined;
}
const argv = yargs(process.argv.slice(2)).options({
  analyze: { type: "boolean", default: false },
  open: { type: "string" },
}).argv as Arguments;

export default argv;
