"use client";
import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { LanguageComparisonChartProps } from "../../../../../utils/typesInterface";

const LanguageComparisonChart: React.FC<LanguageComparisonChartProps> = ({
  languages,
  pass_rates,
  comparison_pass_rates,
}) => {
  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "bar",
      toolbar: {
        show: false,
      },
    },
    plotOptions: {
      bar: {
        horizontal: true,
        barHeight: "70%",
        borderRadius: 4,
        borderRadiusApplication: "end",
        distributed: false,
      },
    },
    dataLabels: {
      enabled: false,
    },
    xaxis: {
      categories: languages,
      title: {
        text: "Pass Rate (%)",
        offsetY: 0,
        style: {
          fontWeight: 400,
          color: "#909193",
          fontSize: "16px",
          fontFamily: "Poppins",
        },
      },
      labels: {
        formatter: (value: string) => {
          return `${Math.round(parseFloat(value))}%`;
        },
        style: {
          colors: "#212427",
          fontSize: "12px",
          fontFamily: "Poppins",
          fontWeight: 600,
        },
      },
      min: 0,
      max: 100,
      tickAmount: 5,
    },
    tooltip: {
      enabled: true,
      y: {
        formatter: (val: number) => {
          return `Pass Rate: ${val.toFixed(0)}%`;
        },
      },
      style: {
        fontFamily: "Poppins",
      },
    },
    yaxis: {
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
      tickAmount: 6,
      axisBorder: {
        show: false,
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
    legend: {
      position: 'top',
      horizontalAlign: 'left',
      offsetY: 20,
      fontSize: '16px',
      fontFamily: 'Poppins',
      fontWeight: 600,
      markers: {
        size: 12,
      },
      itemMargin: {
        horizontal: 25,
        vertical: 10
      },
      labels: {
        colors: '#212427'
      }
    },
    colors: ['#314F8F', '#D6E6F7'],
    states: {
      hover: {
        filter: {
          type: 'darken'
        }
      },
    },
  });

  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: 'Suite Run',
      data: [],
    },
    {
      name: 'Comparison Suite Run',
      data: [],
    }
  ]);

  useEffect(() => {
    setSeries([
      {
        name: 'Suite Run',
        data: pass_rates.map(rate => rate * 100),
      },
      {
        name: 'Comparison Suite Run',
        data: comparison_pass_rates.map(rate => rate * 100),
      }
    ]);
  }, [pass_rates, comparison_pass_rates]);

  useEffect(() => {
    setOptions((prevOptions) => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: languages,
      },
    }));
  }, [languages]);

  return (
    <div className="bg-white rounded-lg  w-full h-full barchart">
      <Chart
        options={options}
        series={series}
        type="bar"
        height={Math.max(languages.length * 70, 300)}
      />
    </div>
  );
};

export default LanguageComparisonChart;
