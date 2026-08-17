import { resolve } from 'node:path';
import CopyPlugin from 'copy-webpack-plugin';
import Dotenv from 'dotenv-webpack';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import HtmlWebpackTagsPlugin from 'html-webpack-tags-plugin';
import MiniCssExtractPlugin from 'mini-css-extract-plugin';
import type { Configuration } from 'webpack';
import webpack from 'webpack';
import WebpackBar from 'webpackbar';
import FriendlyErrorsPlugin from '@nuxt/friendly-errors-webpack-plugin';
import { __DEV__, PROJECT_ROOT } from '../utils/constants';
import entry from '../utils/entry';
import { resolveExtension, resolvePublic, resolveSrc } from '../utils/path';

function getCssLoaders(importLoaders: number) {
    return [
        {
            loader: MiniCssExtractPlugin.loader,
        },
        {
            loader: 'css-loader',
            options: {
                modules: {
                    localIdentName: '[name]-[hash:base64:5]',
                },
                sourceMap: true,
                importLoaders,
            },
        },
    ];
}

const commonConfig: Configuration = {
    context: PROJECT_ROOT,
    entry,
    watchOptions: {
        ignored: ['node_modules/**', 'extension/**'],
    },
    output: {
        publicPath: '/',
        path: resolveExtension(),
        filename: 'js/[name].js',
        // Place hot update patches in the hot folder
        hotUpdateChunkFilename: 'hot/[id].[fullhash].hot-update.js',
        hotUpdateMainFilename: 'hot/[runtime].[fullhash].hot-update.json',
        clean: {
            keep: (filename) => {
                return filename === 'manifest.json';
            },
        },
    },
    resolve: {
        extensions: ['.js', '.ts', '.tsx', '.json'],
        alias: {
            '@': resolveSrc(),
            '@assets': resolvePublic('assets'),
            '@components': resolveSrc('popup', 'components'),
            '@lib': resolveSrc('popup', 'lib'),
            '@hooks': resolveSrc('popup', 'hooks'),
            '@utils': resolveSrc('utils'),
            'process/browser': require.resolve('process/browser'), // Added alias for process/browser
        },
    },
    plugins: [
        new CopyPlugin({
            patterns: [
                {
                    from: resolvePublic(),
                    globOptions: {
                        ignore: ['**/public/*.html'],
                    },
                },
            ],
        }),
        new WebpackBar({
            name: 'Building chrome extension',
            color: '#0f9d58',
        }),
        new HtmlWebpackPlugin({
            chunks: ['popup'],
            filename: 'popup.html',
            title: 'popup page',
            template: resolvePublic('popup.html'),
        }),
        new MiniCssExtractPlugin({
            filename: `css/[name].css`,
            ignoreOrder: false,
        }),
        new FriendlyErrorsPlugin({
            clearConsole: false,
        }),
        new webpack.ProvidePlugin({
            process: 'process/browser',
        }),
        new Dotenv({
            path: resolve(PROJECT_ROOT, '../.env'),
        }),
    ],
    module: {
        noParse: /jquery/,
        rules: [
            {
                test: /\.(js|ts|tsx)$/,
                loader: 'babel-loader',
                options: { cacheDirectory: true },
                exclude: /node_modules/,
            },
            {
                test: /\.module.css$/,
                use: getCssLoaders(1),
            },
            {
                test: /\.css$/,
                exclude: /\.module.css$/,
                use: [
                    {
                        loader: MiniCssExtractPlugin.loader,
                    },
                    {
                        loader: 'css-loader',
                        options: {
                            modules: false,
                            sourceMap: true,
                            importLoaders: 1,
                        },
                    },
                ],
            },
            {
                test: /\.svg$/,
                use: ['@svgr/webpack'],
            },
            {
                test: [/\.bmp$/, /\.gif$/, /\.jpe?g$/, /\.png$/],
                type: 'asset',
                parser: {
                    dataUrlCondition: {
                        maxSize: 10 * 1024,
                    },
                },
                generator: {
                    filename: 'images/[hash][ext][query]',
                },
            },

            {
                test: /\.(ttf|woff|woff2|eot|otf)$/,
                type: 'asset',
                parser: {
                    dataUrlCondition: {
                        maxSize: 10 * 1024,
                    },
                },
                generator: {
                    filename: 'fonts/[hash][ext][query]',
                },
            },
        ],
    },
};

export default commonConfig;
