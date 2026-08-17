"use client";

import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import moment from "moment";

interface EvaluationPerformProps {
  suiteRunNames: string[];
  evaluationsPerformed: number[];
  suiteRun: string[];
}

const EvaluationPerformedChart: React.FC<EvaluationPerformProps> = ({
  suiteRunNames,
  evaluationsPerformed,
  suiteRun,
}) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: "Evaluations Performed",
      data: [],
      color: "#ffe7bc",
    },
  ]);

  useEffect(() => {
    setSeries([
      {
        name: "Evaluations Performed",
        data: evaluationsPerformed.slice().reverse(),
        color: "#ffe7bc",
      },
    ]);
  }, [evaluationsPerformed]);

  useEffect(() => {
    // Calculate the maximum value for y-axis
    const maxDataValue = Math.ceil(Math.max(...evaluationsPerformed, 10) / 10) * 10;

    setOptions((prevOptions) => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: suiteRunNames.slice().reverse(),
      },
      yaxis: {
        ...prevOptions.yaxis,
        max: maxDataValue,
      },
      title: {
        text: `Evaluations Performed - last ${suiteRun?.length} Suite Runs`,
      },
    }));
  }, [suiteRunNames]);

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
        // endingShape: "rounded",
        dataLabels: {
          position: "top", // top, center, bottom
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: function (val: number) {
        return `${val}`;
      },
      offsetY: -16,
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
      text: `Evaluations Performed - last 0 Suite Runs`,
      align: "center",
      style: {
        fontSize: "14px",
        fontWeight: "500",
        fontFamily: "Poppins",
        color: "text-black",
      },
    },
    xaxis: {
      categories: suiteRunNames.slice().reverse(),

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
          fontSize: "11px", // Adjust the font size here
          fontFamily: "Poppins",
        },
      },
    },
    yaxis: {
      min: 0,
      tickAmount: 5, // Number of ticks including the max value
      title: {
        text: "Total Evaluations Performed",
        style: {
          color: "text-black",
          fontWeight: "font-normal",
          fontFamily: "Poppins",
        },
      },
      labels: {
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      }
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

export default EvaluationPerformedChart;
