"use client";
import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { UsageEvaluationPerformProps } from "../../../../../utils/typesInterface";

const PerformanceDistributionChart: React.FC<UsageEvaluationPerformProps> = ({
  list = [],
  categories = [],
}) => {
  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "bar",
      height: 350,
      toolbar: {
        show: false,
      },
    },
    plotOptions: {
      bar: {
        horizontal: true,
        barHeight: "40%",
        borderRadius: 5,
        borderRadiusApplication: "end",
      },
    },
    dataLabels: {
      enabled: false,
    },
    xaxis: {
      categories: categories.slice().reverse(),
      title: {
        text: "Number of Responses",
        offsetY: 10,
        style: {
          fontWeight: 400,
          color: "#909193",
          fontSize: "16px",
          fontFamily: "Poppins",
        },
      },
      labels: {
        formatter: (value: string) => {
          return parseFloat(value).toFixed(0);
        },
        style: {
          colors: "#212427",
          fontSize: "12px",
          fontFamily: "Poppins",
          fontWeight: 600,
        },
      },
      tickAmount: 3,
    },
    tooltip: {
      enabled: true,
      y: {
        formatter: (val: number) => {
          return `Number of Responses: ${val} `;
        },
      },
      style: {
        fontFamily: "Poppins",
      },
    },
    yaxis: {
      title: {
        text: "Response Time (secs)",
        offsetX: 10,
        style: {
          fontWeight: 400,
          color: "#909193",
          fontSize: "16px",
          fontFamily: "Poppins",
        },
      },
      labels: {
        style: {
          colors: "#212427",
          fontSize: "12px",
          fontFamily: "Poppins",
          fontWeight: 600,
        },
      },
      reversed: false,
      axisTicks: {
        show: true,
      },
    },
    grid: {
      xaxis: {
        lines: {
          show: true,
        },
      },
      yaxis: {
        lines: {
          show: false,
        },
      },
    },
  });

  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      data: [],
    },
  ]);

  useEffect(() => {
    setSeries([
      {
        data: list.slice().reverse(),
      },
    ]);
  }, [list]);

  useEffect(() => {
    setOptions((prevOptions) => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: categories.slice().reverse(),
      },
    }));
  }, [categories]);

  return (
    <div className="bg-white rounded-lg  w-full h-full barchart">
      <Chart options={options} series={series} type="bar" height={450} />
    </div>
  );
};

export default PerformanceDistributionChart;
