import type { InputProps } from "antd";
import { Input as AntInput } from "antd";

export default function Input({ input }: { input: InputProps }) {
  return <AntInput {...input} />;
}
