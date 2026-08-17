import chalk from "ansi-colors";
import console from "consola";
import exitHook from "exit-hook";
import express from "express";
import webpack from "webpack";
import devConfig from "./configs/webpack.dev";
import setupMiddlewares from "./middlewares";
import { HOST, PORT as DEFAULT_PORT } from "./utils/constants";
import getPort from "./utils/getPort";

import "./watcher";

async function start() {
  const compiler = webpack(devConfig);
  const devServer = express();

  setupMiddlewares(devServer, compiler);
  const PORT = await getPort(HOST, DEFAULT_PORT);
  const httpServer = devServer.listen(PORT, HOST, () => {
    const coloredAddress = chalk.magenta.underline(`http://${HOST}:${PORT}`);
    console.info(`DevServer is running at ${coloredAddress} ✔`);
  });

  exitHook(() => {
    httpServer.close();
    console.log(chalk.greenBright.bold(`\n${Math.random() > 0.5 ? "See you again" : "Goodbye"}!`));
  });
}
start();
