"use client";

import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import moment from "moment";

interface SuiteRunPerformanceChartProps {
  suiteRunNames: string[];
  completionTimes: number[];
}

const SuiteRunPerformanceChart: React.FC<SuiteRunPerformanceChartProps> = ({
  suiteRunNames,
  completionTimes,
}) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: "Completion Time",
      data: [],
      color: "#388AEB",
    },
  ]);

  useEffect(() => {
    setSeries([
      {
        name: "Completion Time",
        data: completionTimes
          ?.slice()
          .reverse()
          .map((value) => Number(value.toFixed(0))) || [],
        color: "#388AEB",
      },
    ]);
  }, [completionTimes]);

  useEffect(() => {
    setOptions((prevOptions) => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: suiteRunNames.slice().reverse(),
      },
      title: {
        text: `Completion Time - last ${suiteRunNames?.length} Suite Runs`,
      },
    }));
  }, [suiteRunNames]);

  const formatSeconds = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "bar",
      toolbar: {
        show: true,
        tools: {
          download: true,
        }
      }
    },

    plotOptions: {
      bar: {
        borderRadiusApplication: "end",
        borderRadiusWhenStacked: "last",
        horizontal: false,
        columnWidth: "60%",

        dataLabels: {
          position: "top",
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: function (val: number) {
        return formatSeconds(val);
      },
      offsetY: -18,
      offsetX: 2,
      style: {
        fontSize: "10px",
        colors: ["text-black"],
        fontFamily: "Poppins",
      },
    },

    stroke: {
      show: true,
      width: 6,
      colors: ["transparent"],
    },
    title: {
      align: "center",
      style: {
        fontSize: "14px",
        fontWeight: "500",
        fontFamily: "Poppins",
        color: "text-black",
      },
    },
    xaxis: {
      categories: [],
      labels: {
        formatter: function (value: string): string {
          if (!value) {
            return "";
          }

          if (moment(value, moment.ISO_8601, true).isValid()) {
            return moment.utc(value).local().format("MMM DD");
          }
          return value.length > 17 ? value.substring(0, 14) + "..." : value;
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      },
    },
    yaxis: {
      min: 0,
      max: function (max: number) {
        // Convert to minutes and round up to nearest 30
        const minutesRoundedTo30 = Math.ceil(max / 60 / 30) * 30;
        // Convert back to seconds
        return minutesRoundedTo30 * 60;
      },
      tickAmount: 4,
      labels: {
        formatter: function (value) {
          return formatSeconds(value);
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      },
      title: {
        text: "Suite Run Completion Time",
        style: {
          color: "text-black",
          fontWeight: "font-normal",
          fontFamily: "Poppins",
        },
      },
    },
    fill: {
      opacity: 1,
    },
    tooltip: {
      enabled: true,
      style: {
        fontFamily: "Poppins",
      },
      x: {
        formatter: function (value: number) {
          if (moment(value.toString(), moment.ISO_8601, true).isValid()) {
            return moment.utc(value.toString()).local().format("MMM DD");
          }
          return value.toString();
        }
      },
      y: {
        formatter: function (value: number) {
          return formatSeconds(value);
        }
      }
    },
    legend: {
      position: "bottom",
      show: false,
      markers: {
        size: 11,
      },
      fontFamily: "Poppins",
    },
  });

  return (
    <div className="w-full">
      <div className="chart">
        <Chart options={options} series={series} type="bar" height={260} />
      </div>
    </div>
  );
};

export default SuiteRunPerformanceChart;
