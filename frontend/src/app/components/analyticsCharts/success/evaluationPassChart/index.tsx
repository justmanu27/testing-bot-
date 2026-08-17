"use client";

import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import moment from "moment";

interface EvaluationPassProps {
  suiteRunNames: string[];
  evaluationPassRates: number[];
  suiteRun: string[];
}

const EvaluationPassChart: React.FC<EvaluationPassProps> = ({
  suiteRunNames,
  evaluationPassRates,
  suiteRun,
}) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: "Evaluations Passed",
      data: [],
      color: "#54CA6E",
    },
  ]);

  useEffect(() => {
    setSeries([
      {
        name: "Evaluations Passed",
        data: evaluationPassRates
          ?.slice()
          .reverse()
          .map((value) => Number(value.toFixed(0))) || [],
        color: "#54CA6E",
      },
    ]);
  }, [evaluationPassRates]);

  useEffect(() => {
    setOptions((prevOptions) => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: suiteRunNames.slice().reverse(),
      },
      title: {
        text: `Evaluation Pass Rate - last ${suiteRun?.length} Suite Runs`,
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

        dataLabels: {
          position: "top",
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: function (val: number) {
        return `${val}%`;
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
      text: "Evaluations Performed - last 0 Suite Runs",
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
      max: 100,
      tickAmount: 4,
      labels: {
        formatter: function (value) {
          return value.toFixed(0) + "%";
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      },
      title: {
        text: "Evaluations Passed",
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

export default EvaluationPassChart;
