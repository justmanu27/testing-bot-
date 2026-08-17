"use client";

import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { TestStatus } from "../../../../../utils/typesInterface";
import moment from "moment";
import getColorClass from "../../../../../utils/statusColorClass";

interface TestResultChartProps {
  testStatuses: TestStatus[];
  suiteRunNames: string[];
  suiteRun: string[];
}

const TestResultChart: React.FC<TestResultChartProps> = ({
  testStatuses,
  suiteRunNames,
  suiteRun,
}) => {
  const [series, setSeries] = useState<
    { data: number[]; name: string; color: string }[]
  >([
    {
      name: "",
      data: [],
      color: "",
    },
  ]);

  useEffect(() => {
    if (testStatuses) {
      setSeries(
        testStatuses.map((item) => ({
          name: item.name,
          data: item.data.slice().reverse(),
          color: getColorClass(item?.name),
        }))
      );
    }
  }, [testStatuses]);

  useEffect(() => {
    setOptions((prevOptions) => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: suiteRunNames.slice().reverse(),
      },
      title: {
        text: `Test Run Statuses in last ${suiteRun?.length} Suite Runs`,
      },
    }));
  }, [suiteRunNames]);

  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "bar",
      stacked: true,
      stackType: "100%",
      zoom: {
        enabled: false,
      },
    },

    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: "60%",
        borderRadiusApplication: "end", // 'around', 'end'
        borderRadiusWhenStacked: "last", // 'all', 'last'
      },
    },
    title: {
      text: "Test Run Statuses in last 0 Suite Runs",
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
      title: {
        text: "Percent",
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
    dataLabels: {
      style: {
        colors: ["text-black"],
        fontSize: "8px",
        fontFamily: "Poppins",
        fontWeight: "500",
      },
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
      show: true,
      markers: {
        size: 11,
      },
      fontFamily: "Poppins",
    },
    fill: {
      opacity: 1,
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

export default TestResultChart;

