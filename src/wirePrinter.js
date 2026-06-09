import { ThermalPrinter, PrinterTypes, CharacterSet, BreakLine } from 'node-thermal-printer';

export async function printToWire(productText, context = {}) {
  const label = [context.textProductType ?? context.productCode, context.productId].filter(Boolean).join(' ');
  console.log(`\n===== RCVD${label ? ` ${label}` : ''} =====\n`);
  console.log(`shouldPrint=${context.shouldPrint} expirationDate=${context.expirationDate ?? 'none'}`);
  console.log(productText);
  if(context.shouldPrint) {
	printWire(productText);
  }
}

function printWire(wire) {
	try {	
		let printer = new ThermalPrinter({
			type: PrinterTypes.EPSON,
			characterSet: CharacterSet.PC437_USA,
			interface: 'tcp://192.168.1.87'
		});
		
		printLineWrapped(printer, wire);
		printer.cut();
		printer.beep();
		try {
			let execute = printer.execute()
			console.log("Print done!");
		} catch (error) {
			console.error("Print failed:", error);
		}
	} catch (error) {
		console.error("Print failed:", error);
	}
}

function printLineWrapped(printer, text, width=48) {
  const lines = text.split(/\r?\n/);

  for (let line of lines) {
	line = line.replace(/^\s+/, '');

	if (line.length <= width) {
	  printer.println(line);
	  continue;
	}

	let currentLine = '';
	const words = line.split(/\s+/);

	for (const word of words) {
	  if ((currentLine + (currentLine ? ' ' : '') + word).length > width) {
		printer.println(currentLine.trimStart());
		currentLine = word;
	  } else {
		currentLine += (currentLine ? ' ' : '') + word;
	  }
	}

	if (currentLine) printer.println(currentLine.trimStart());
  }
}