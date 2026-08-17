"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { OverViewResultChartProps } from "../../../../../utils/typesInterface";
import getColorClass from "../../../../../utils/statusColorClass";

const OverViewResultChart: React.FC<OverViewResultChartProps> = ({
  list,
  labelData,
  name,
  id,
  onHover,
  highlightIndex,
}) => {
  const chartRef = useRef<any>(null);

  // Compute series and colors from props directly to avoid stale state issues
  const series = useMemo(() => list || [], [list]);
  const colors = useMemo(() =>
    labelData?.map(label => getColorClass(label)) || [],
    [labelData]
  );
  const total = useMemo(() =>
    series.reduce((acc, val) => acc + val, 0),
    [series]
  );

  const options = useMemo<ApexOptions>(() => ({
    chart: {
      id: id,
      type: "donut",
      height: 350,
      events: {
        dataPointMouseEnter: function (event, chartContext, config) {
          onHover?.(config.dataPointIndex);
        },
        dataPointMouseLeave: function () {
          onHover?.(null);
        },
      },
    },
    labels: labelData || [],
    colors: colors.length > 0 ? colors : [
      "#388AEB",
      "#54CA6E",
      "#E7C200",
      "#E1654A",
      "#212427",
      "#E1654A",
      "#212427",
    ],
    plotOptions: {
      pie: {
        donut: {
          labels: {
            show: true,
            name: {
              show: true,
              fontSize: "24px",
              fontWeight: 600,
              offsetY: 10,
            },
            value: {
              show: false,
            },
            total: {
              show: true,
              label: `${total} ${name || ""}`,
              fontSize: "16px",
              fontWeight: "400",
              fontFamily: "Poppins",
              color: "#909193",
            },
          },
        },
      },
    },
    tooltip: {
      enabled: true,
      style: {
        fontFamily: "Poppins",
      },
    },
    legend: {
      position: "right",
      offsetY: 100,
      fontSize: "16px",
      fontWeight: "400",
      fontFamily: "Poppins",
      labels: {
        colors: "#212427",
        useSeriesColors: false,
      },
      markers: {
        size: 10,
      },
      formatter: function (seriesName, opts) {
        return ` ${seriesName} - ${opts?.w?.globals?.series[opts?.seriesIndex]}`;
      },
    },
    dataLabels: {
      enabled: true,
      formatter: function (val: number) {
        return `${val.toFixed(0)}%`;
      },
      style: {
        fontFamily: "Poppins",
        fontSize: "12px",
        colors: ["#ffffff"],
      },
      dropShadow: {
        enabled: false,
      },
    },
  }), [id, labelData, colors, total, name, onHover]);

  // Handle highlight changes
  useEffect(() => {
    if (chartRef.current && chartRef.current.chart) {
      const chart = chartRef.current.chart;

      if (highlightIndex !== null) {
        const highlightedColors = colors.map((color, index) =>
          index === highlightIndex ? "#f00" : color
        );
        chart.updateOptions({
          colors: highlightedColors,
        });
      } else {
        chart.updateOptions({
          colors: colors,
        });
      }
    }
  }, [highlightIndex, colors]);

  // Don't render chart if there's no data
  if (!series || series.length === 0 || !labelData || labelData.length === 0) {
    return (
      <div id={id} className="bg-white rounded-lg w-full h-full p-4 flex items-center justify-center">
        <p className="text-gray-400">No data available</p>
      </div>
    );
  }

  return (
    <div id={id} className="bg-white rounded-lg w-full h-full p-4">
      <Chart
        ref={chartRef}
        options={options}
        series={series}
        type="donut"
        height={450}
        key={`${id}-${series.join('-')}`}
      />
    </div>
  );
};

export default OverViewResultChart;
